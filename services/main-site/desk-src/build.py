"""blender -b --python build.py -- preview OUT.png [samples]   |   -- bake OUTDIR [samples]   |   -- env OUTDIR

preview renders the scene as the path tracer sees it. bake writes the lighting into
textures and exports what the page loads.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scene as S
from mathutils import Matrix

FOOT = os.environ.get("FOOT_GLB", os.path.expanduser("~/repos/skamensky/foot-3d/runs/viewer/foot-2k.glb"))
argv = sys.argv[sys.argv.index("--") + 1:]


def gpu(sc, samples):
    sc.render.engine = "CYCLES"
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices: d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"; sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.01
    sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 5
    sc.cycles.sample_clamp_indirect = 8
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = float(os.environ.get("EXPOSURE", "0"))


def add_foot():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=FOOT)
    foot = [o for o in bpy.data.objects if o not in before and o.type == "MESH"][0]
    for o in set(bpy.data.objects) - before:
        if o is not foot: bpy.data.objects.remove(o)
    foot.name = "foot"
    foot.matrix_world = Matrix.Translation((0.03, 0.05, 0)) @ Matrix.Scale(1.5, 4) @ Matrix.Rotation(math.radians(float(os.environ.get("FOOT_ROT", "150"))), 4, "Z") @ foot.matrix_world
    return foot


def env(out):
    """room.hdr -> env.webp: half size, 8 bits, stored as the cube root of light / 16 (the page undoes it)."""
    import numpy as np
    im = bpy.data.images.load(os.path.join(out, "room.hdr")); w, h = im.size
    px = np.array(im.pixels[:], dtype=np.float32).reshape(h // 2, 2, w // 2, 2, 4).mean((1, 3))
    px[..., :3] = np.clip(px[..., :3] / 16, 0, 1) ** (1 / 3); px[..., 3] = 1
    o = bpy.data.images.new("env", w // 2, h // 2, alpha=False); o.colorspace_settings.name = "Non-Color"
    o.pixels.foreach_set(px.ravel()); o.filepath_raw = os.path.join(out, "env.webp"); o.file_format = "WEBP"; o.save()


if argv[0] == "env":
    env(argv[1]); sys.exit(0)

sc = S.build()
foot = add_foot()
if argv[0] == "preview":
    gpu(sc, int(argv[2]) if len(argv) > 2 else 200)
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1400, 900
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = argv[1]
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------- bake
def group_of(o):
    n = o.name
    if n.endswith(("_screen", "_text")) or n == "room_sky": return None
    if n == "foot": return "foot"
    if n.startswith("desk_plank"): return "desk"
    if n.startswith(("room_", "desk_")): return "room"
    return "props"


SIZE = {"desk": 4096, "room": 4096, "props": 2048, "foot": 2048}


def select(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def unwrap(objs):
    select(objs)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.003, rotate=False, shape_method="AABB")
    print("UNWRAPPED", objs[0].name, flush=True)
    bpy.ops.object.mode_set(mode="OBJECT")


def bake_group(sc, name, objs, out, samples):
    size = SIZE[name]
    light = bpy.data.images.new(f"{name}_light", size, size, float_buffer=True, alpha=False)
    rough = bpy.data.images.new(f"{name}_rough", size // 2, size // 2, alpha=False)
    rough.colorspace_settings.name = "Non-Color"
    copies = {}
    for o in objs:
        o.data = o.data.copy() if o.data.users > 1 else o.data
        for slot in o.material_slots:
            m = slot.material
            if m not in copies:
                c = m.copy(); c.name = f"{m.name}__{name}"
                b = c.node_tree.nodes["Principled BSDF"]
                b.inputs["Metallic"].default_value = 0          # the page adds reflections itself
                n = c.node_tree.nodes.new("ShaderNodeTexImage"); n.name = "bake_target"
                c.node_tree.nodes.active = n
                copies[m] = c
            slot.material = copies[m]
    def target(img):
        for c in copies.values(): c.node_tree.nodes["bake_target"].image = img
    select(objs)
    sc.render.bake.use_clear = False
    sc.render.bake.margin = 8; sc.render.bake.margin_type = "EXTEND"
    sc.render.bake.use_selected_to_active = False
    target(rough); sc.cycles.samples = 4
    bpy.ops.object.bake(type="ROUGHNESS")
    target(light); sc.cycles.samples = samples
    bpy.ops.object.bake(type="COMBINED", pass_filter={"EMIT", "DIRECT", "INDIRECT", "DIFFUSE", "TRANSMISSION"})
    st = sc.render.image_settings
    st.file_format = "PNG"; st.color_mode = "RGB"; st.color_depth = "8"; st.compression = 30
    light.save_render(os.path.join(out, f"{name}_light.png"), scene=sc)
    rough.filepath_raw = os.path.join(out, f"{name}_rough.png"); rough.file_format = "PNG"; rough.save()
    return os.path.join(out, f"{name}_light.png"), rough.filepath_raw


def baked_material(name, light_png, rough_png, keep=None):
    m = bpy.data.materials.new(f"baked_{name}"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    li = nt.nodes.new("ShaderNodeTexImage"); li.image = bpy.data.images.load(light_png)
    nt.links.new(li.outputs["Color"], b.inputs["Emission Color"]); b.inputs["Emission Strength"].default_value = 1
    ro = nt.nodes.new("ShaderNodeTexImage"); ro.image = bpy.data.images.load(rough_png); ro.image.colorspace_settings.name = "Non-Color"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(ro.outputs["Color"], sep.inputs["Color"]); nt.links.new(sep.outputs["Green"], b.inputs["Roughness"])
    if keep:                                              # the carving keeps its own surface relief
        src = keep.node_tree
        for n in src.nodes:
            if n.type == "NORMAL_MAP":
                img = n.inputs["Color"].links[0].from_node.image
                ni = nt.nodes.new("ShaderNodeTexImage"); ni.image = img; img.colorspace_settings.name = "Non-Color"
                nm = nt.nodes.new("ShaderNodeNormalMap")
                nt.links.new(ni.outputs["Color"], nm.inputs["Color"]); nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    return m


def assign(o, m):
    o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0


def join(objs, name):
    select(objs); bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return o


def export(path, objs):
    select(objs)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_image_format="WEBP",
                              export_image_quality=int(os.environ.get("WEBP_Q", "88")), export_apply=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_animations=False, export_extras=False,
                              export_tangents=False, export_materials="EXPORT")


if argv[0] == "bake":
    out = argv[1]; os.makedirs(out, exist_ok=True)
    samples = int(argv[2]) if len(argv) > 2 else 512
    gpu(sc, samples)
    sc.cycles.use_adaptive_sampling = False
    groups = {}
    for o in list(bpy.data.objects):
        if o.type == "MESH" and group_of(o): groups.setdefault(group_of(o), []).append(o)
    for name in ("desk", "room", "props"): unwrap(groups[name])
    # one mesh per thing the page can point at, so each group bakes in a few passes
    groups["desk"] = [join(groups["desk"], "desk")]
    groups["room"] = [join(groups["room"], "room")]
    hots = ("spawnkit", "kvm", "formql", "writing", "contact", "deco")
    by_hot = {h: [o for o in groups["props"] if o.name.startswith(h + "_")] for h in hots}
    groups["props"] = [join(by_hot[h], h) for h in hots]
    foot_src = foot.material_slots[0].material
    mats = {}
    for name, objs in groups.items():
        l, r = bake_group(sc, name, objs, out, samples)
        mats[name] = baked_material(name, l, r, keep=foot_src if name == "foot" else None)
        print("BAKED", name, flush=True)

    # what the reflections see: the room from just above the desk
    pano = bpy.data.cameras.new("pano"); pano.type = "PANO"; pano.panorama_type = "EQUIRECTANGULAR"
    po = bpy.data.objects.new("pano", pano); sc.collection.objects.link(po)
    po.location = (0, -0.05, 0.3); po.rotation_euler = (math.radians(90), 0, 0)
    sc.camera = po; sc.cycles.samples = 256; sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1024, 512
    sc.render.image_settings.file_format = "HDR"; sc.render.filepath = os.path.join(out, "room.hdr")
    bpy.ops.render.render(write_still=True)
    env(out)

    for name, objs in groups.items():
        for o in objs: assign(o, mats[name])
    parts = groups["desk"] + groups["room"] + groups["props"]
    parts += [o for o in bpy.data.objects if o.type == "MESH" and (o.name.endswith(("_screen", "_text")) or o.name == "room_sky")]
    # a light stand-in for the carving, replaced when the full one arrives
    select([foot]); bpy.ops.object.duplicate(); proxy = bpy.context.view_layer.objects.active; proxy.name = "foot_proxy"
    dm = proxy.modifiers.new("d", "DECIMATE"); dm.ratio = 0.04
    bpy.ops.object.modifier_apply(modifier="d")
    small = bpy.data.images.load(os.path.join(out, "foot_light.png")); small.scale(512, 512)
    small.filepath_raw = os.path.join(out, "foot_light_small.png"); small.file_format = "PNG"; small.save()
    pm = bpy.data.materials.new("baked_foot_proxy"); pm.use_nodes = True
    pb = pm.node_tree.nodes["Principled BSDF"]; pb.inputs["Base Color"].default_value = (0, 0, 0, 1); pb.inputs["Roughness"].default_value = 0.55
    pi = pm.node_tree.nodes.new("ShaderNodeTexImage"); pi.image = bpy.data.images.load(small.filepath_raw)
    pm.node_tree.links.new(pi.outputs["Color"], pb.inputs["Emission Color"]); pb.inputs["Emission Strength"].default_value = 1
    assign(proxy, pm)
    export(os.path.join(out, "desk.glb"), parts + [proxy])
    export(os.path.join(out, "foot.glb"), [foot])

    # phones get the same scene with a quarter of the texture pixels and a lighter carving
    def shrink(m):
        for n in m.node_tree.nodes:
            if n.type == "TEX_IMAGE" and n.image and "small" not in n.image.name:
                i = n.image; i.scale(i.size[0] // 2, i.size[1] // 2)
                i.filepath_raw = os.path.join(out, "s_" + os.path.basename(i.filepath_raw or i.name + ".png")); i.file_format = "PNG"; i.save()
    for m in mats.values(): shrink(m)
    export(os.path.join(out, "desk-s.glb"), parts + [proxy])
    dm = foot.modifiers.new("d", "DECIMATE"); dm.ratio = 0.2
    select([foot]); bpy.ops.object.modifier_apply(modifier="d")
    export(os.path.join(out, "foot-s.glb"), [foot])
