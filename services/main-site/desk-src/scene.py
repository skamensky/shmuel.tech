"""The desk scene, built from nothing in Blender. Units are metres, the desk surface is z = 0.

Every object is named <hotspot>_<part>; the page reads the hotspot from the name.
Run through build.py.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix

R = math.radians
DESK_Z = 0.74


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.5, metallic=0.0, emit=None, emit_strength=1.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Coat Weight"].default_value = coat
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    return m


def wood(name, dark, light, rough=0.42, scale=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    info = nt.nodes.new("ShaderNodeObjectInfo")
    off = nt.nodes.new("ShaderNodeVectorMath"); off.operation = "ADD"
    mul = nt.nodes.new("ShaderNodeVectorMath"); mul.operation = "SCALE"; mul.inputs[0].default_value = (37, 11, 5)
    nt.links.new(info.outputs["Random"], mul.inputs["Scale"])
    nt.links.new(tc.outputs["Object"], off.inputs[0]); nt.links.new(mul.outputs[0], off.inputs[1])
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (0.7 * scale, 9 * scale, 9 * scale)
    nt.links.new(off.outputs[0], mp.inputs[0])
    grain = nt.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 5; grain.inputs["Detail"].default_value = 9
    grain.inputs["Roughness"].default_value = 0.62; grain.inputs["Distortion"].default_value = 1.6
    nt.links.new(mp.outputs[0], grain.inputs["Vector"])
    mp2 = nt.nodes.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (1.5 * scale, 160 * scale, 160 * scale)
    nt.links.new(off.outputs[0], mp2.inputs[0])
    pores = nt.nodes.new("ShaderNodeTexNoise"); pores.inputs["Scale"].default_value = 4; pores.inputs["Detail"].default_value = 4
    nt.links.new(mp2.outputs[0], pores.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.32; ramp.color_ramp.elements[0].color = (*dark, 1)
    ramp.color_ramp.elements[1].position = 0.72; ramp.color_ramp.elements[1].color = (*light, 1)
    nt.links.new(grain.outputs["Fac"], ramp.inputs["Fac"])
    pr = nt.nodes.new("ShaderNodeValToRGB")
    pr.color_ramp.elements[0].position = 0.25; pr.color_ramp.elements[0].color = (0.62, 0.62, 0.62, 1)
    pr.color_ramp.elements[1].position = 0.6; pr.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(pores.outputs["Fac"], pr.inputs["Fac"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs["Factor"].default_value = 1
    nt.links.new(ramp.outputs["Color"], mix.inputs["A"]); nt.links.new(pr.outputs["Color"], mix.inputs["B"])
    tint = nt.nodes.new("ShaderNodeHueSaturation")
    val = nt.nodes.new("ShaderNodeMapRange"); val.inputs["To Min"].default_value = 0.86; val.inputs["To Max"].default_value = 1.1
    nt.links.new(info.outputs["Random"], val.inputs["Value"]); nt.links.new(val.outputs[0], tint.inputs["Value"])
    nt.links.new(mix.outputs["Result"], tint.inputs["Color"])
    nt.links.new(tint.outputs["Color"], b.inputs["Base Color"])
    rr = nt.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value = rough + 0.18; rr.inputs["To Max"].default_value = rough - 0.06
    nt.links.new(pores.outputs["Fac"], rr.inputs["Value"]); nt.links.new(rr.outputs[0], b.inputs["Roughness"])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.12; bump.inputs["Distance"].default_value = 0.0004
    nt.links.new(pores.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs[0], b.inputs["Normal"])
    return m


def finish(bm, name, material, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    from mathutils import Euler
    o.matrix_world = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
    if material: me.materials.append(material)
    if smooth:
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=R(38))
    return o


def slab(name, size, material, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, corner=0.0, seg=3):
    """A box sitting on z = 0 of its own frame. corner rounds the vertical edges, bevel the rest."""
    w, d, h = size
    bm = bmesh.new()
    if corner > 0:
        pts = []
        n = 8
        for cx, cy, a0 in ((w / 2 - corner, d / 2 - corner, 0), (-w / 2 + corner, d / 2 - corner, 90),
                           (-w / 2 + corner, -d / 2 + corner, 180), (w / 2 - corner, -d / 2 + corner, 270)):
            for i in range(n + 1):
                a = R(a0 + 90 * i / n)
                pts.append(bm.verts.new((cx + corner * math.cos(a), cy + corner * math.sin(a), 0)))
        f = bm.faces.new(pts)
        r = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(bm, verts=[v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, h))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel > 0:
            edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-7]
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=seg, profile=0.5, affect="EDGES")
    else:
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, verts=bm.verts, vec=(w, d, h))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, h / 2))
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect="EDGES")
    return finish(bm, name, material, loc, rot)


def quad(name, w, d, material, loc=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, d / 2, 0), (-w / 2, d / 2, 0))]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.new("UVMap")
    for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[uv].uv = c
    return finish(bm, name, material, loc, rot, smooth=False)


def lathe(name, profile, material, loc=(0, 0, 0), steps=48):
    bm = bmesh.new()
    vs = [bm.verts.new((r, 0, z)) for r, z in profile]
    es = [bm.edges.new((a, b)) for a, b in zip(vs, vs[1:])]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=R(360), steps=steps)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, name, material, loc)


def tube(name, points, radius, material, handles="AUTO", ring=4, along=16):
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = radius; cu.bevel_resolution = ring; cu.resolution_u = along; cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER"); sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co = p; bp.handle_left_type = bp.handle_right_type = handles
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(material)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    m = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(m)
    for p in me.polygons: p.use_smooth = True
    return m


def text(name, body, size, material):
    """Flat lettering 0.1 mm proud, as a mesh, its baseline on the frame's x axis."""
    cu = bpy.data.curves.new(name, "FONT"); cu.body = body; cu.size = size; cu.extrude = 0.00005
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    w = max(v.co.x for v in me.vertices)
    for v in me.vertices: v.co.x -= w / 2; v.co.z += 0.00005
    m = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(m)
    me.materials.append(material)
    return m


def parent_all(objs, loc, rot_z):
    """Move a group built around its own origin onto the desk."""
    M = Matrix.Translation(loc) @ Matrix.Rotation(rot_z, 4, "Z")
    for o in objs: o.matrix_world = M @ o.matrix_world


def build():
    reset()
    sc = bpy.context.scene
    random.seed(4)

    paper = mat("wall", (0.86, 0.88, 0.86), 0.9)
    oak = wood("oak", (0.42, 0.25, 0.12), (0.72, 0.5, 0.29))
    floor_w = wood("floor", (0.16, 0.1, 0.06), (0.3, 0.2, 0.12), rough=0.5, scale=0.5)
    white = mat("white", (0.9, 0.9, 0.88), 0.55)
    steel = mat("steel", (0.2, 0.21, 0.22), 0.35, 1.0)
    alu = mat("alu", (0.78, 0.79, 0.8), 0.32, 1.0)
    dark = mat("dark", (0.02, 0.022, 0.025), 0.4)
    keys = mat("keys", (0.035, 0.037, 0.04), 0.55)
    glass = mat("glass", (0.012, 0.013, 0.016), 0.06, coat=1.0)
    cobalt = mat("cobalt", (0.014, 0.05, 0.75), 0.45)
    cobalt_gloss = mat("cobalt_gloss", (0.014, 0.05, 0.75), 0.12, coat=1.0)
    sheet = mat("sheet", (0.93, 0.93, 0.9), 0.75)
    pages = mat("pages", (0.87, 0.84, 0.76), 0.8)
    cloth_a = mat("cloth_ink", (0.035, 0.05, 0.05), 0.85)
    cloth_b = mat("cloth_sand", (0.62, 0.52, 0.36), 0.85)
    ceramic = mat("ceramic", (0.9, 0.9, 0.87), 0.12, coat=0.6)
    pcb = mat("pcb", (0.01, 0.03, 0.16), 0.35, coat=0.5)
    gold = mat("gold", (0.9, 0.62, 0.2), 0.3, 1.0)
    kraft = mat("kraft", (0.6, 0.45, 0.28), 0.8)
    screen = mat("screen", (0, 0, 0), 0.1, emit=(0.06, 0.08, 0.14), emit_strength=1.0)
    phone_screen = mat("phone_screen", (0, 0, 0), 0.1, emit=(0.08, 0.1, 0.16), emit_strength=1.0)
    sky = mat("sky", (0, 0, 0), 1, emit=(1.0, 0.86, 0.66), emit_strength=7)

    # --- room --------------------------------------------------------------------
    x0, x1, y0, y1, zf, zc, t = -1.5, 2.6, -3.2, 0.37, -DESK_Z, 1.9, 0.2
    def wall(name, lo, hi, m=paper):
        s = [hi[i] - lo[i] for i in range(3)]
        return slab(name, s, m, loc=((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    wall("room_floor", (x0 - t, y0 - t, zf - t), (x1 + t, y1 + t, zf), floor_w)
    wall("room_ceiling", (x0 - t, y0 - t, zc), (x1 + t, y1 + t, zc + t))
    wall("room_back", (x0 - t, y1, zf), (x1 + t, y1 + t, zc))
    wall("room_front", (x0 - t, y0 - t, zf), (x1 + t, y0, zc))
    wall("room_right", (x1, y0, zf), (x1 + t, y1, zc))
    # left wall with a window: y in [wy0, wy1], z in [wz0, wz1]
    wy0, wy1, wz0, wz1 = -1.15, 0.12, 0.22, 1.45
    wall("room_left_a", (x0 - t, y0, zf), (x0, wy0, zc))
    wall("room_left_b", (x0 - t, wy1, zf), (x0, y1, zc))
    wall("room_left_c", (x0 - t, wy0, zf), (x0, wy1, wz0))
    wall("room_left_d", (x0 - t, wy0, wz1), (x0, wy1, zc))
    fx = x0 - t + 0.06
    for i, (a, b) in enumerate((((wy0, wz0), (wy1, wz0 + 0.05)), ((wy0, wz1 - 0.05), (wy1, wz1)), ((wy0, wz0), (wy0 + 0.05, wz1)),
                                ((wy1 - 0.05, wz0), (wy1, wz1)), (((wy0 + wy1) / 2 - 0.02, wz0), ((wy0 + wy1) / 2 + 0.02, wz1)),
                                ((wy0, (wz0 + wz1) / 2 + 0.16), (wy1, (wz0 + wz1) / 2 + 0.2)))):
        wall(f"room_frame{i}", (fx, a[0], a[1]), (fx + 0.05, b[0], b[1]), white)
    slab("room_sill", (0.26, wy1 - wy0 + 0.1, 0.03), white, loc=(x0 - 0.07, (wy0 + wy1) / 2, wz0 - 0.03), bevel=0.004)
    s = quad("room_sky", 6, 6, sky, loc=(x0 - 1.6, -0.5, 1.0), rot=(0, R(90), 0))
    s.visible_shadow = False
    slab("room_skirting", (x1 - x0, 0.015, 0.09), white, loc=((x0 + x1) / 2, y1 - 0.0075, zf), bevel=0.003)

    # --- desk --------------------------------------------------------------------
    W, Dp, n = 1.5, 0.72, 5
    for i in range(n):
        d = Dp / n
        slab(f"desk_plank{i}", (W, d, 0.032), oak, loc=(0, -Dp / 2 + d * (i + 0.5), -0.032), bevel=0.0012, seg=2)
    slab("desk_apron_f", (W - 0.14, 0.02, 0.07), oak, loc=(0, -Dp / 2 + 0.07, -0.102), bevel=0.001)
    slab("desk_apron_b", (W - 0.14, 0.02, 0.07), oak, loc=(0, Dp / 2 - 0.07, -0.102), bevel=0.001)
    for sx in (-1, 1):
        for sy in (-1, 1):
            slab(f"desk_leg{sx}{sy}", (0.035, 0.035, DESK_Z - 0.032), steel, loc=(sx * (W / 2 - 0.06), sy * (Dp / 2 - 0.07), -DESK_Z), bevel=0.003)

    # --- laptop: Spawnkit, a Lenovo Legion 5 16IRX9 in Luna Grey -------------------
    # 360 x 262 mm, 16:10 screen, a numeric keypad, and the Legion's own shape: the hinge sits
    # well in front of the back edge, whose rear block carries the ports, and the lid's top edge
    # has a lip over the webcam.
    g = []
    luna = mat("luna_grey", (0.085, 0.09, 0.1), 0.42, 1.0)
    lw, ld, bh = 0.36, 0.262, 0.019
    hy = ld / 2 - 0.034                                          # hinge line; the rear block is behind it
    g.append(slab("spawnkit_base", (lw, ld, bh), luna, corner=0.01, bevel=0.0025))
    for i, x in enumerate((-0.12, -0.095, -0.07, 0.06, 0.085, 0.11, 0.135)):   # ports along the back
        g.append(slab(f"spawnkit_port{i}", (0.012 if i % 3 else 0.009, 0.0012, 0.005 if i % 3 else 0.0035), dark,
                      loc=(x, ld / 2 - 0.0004, 0.006), bevel=0.0004, seg=1))
    for s in (-1, 1):                                            # the rear block's side vents
        for i in range(9):
            g.append(slab(f"spawnkit_vent{s}_{i}", (0.0012, 0.0024, 0.007), dark, loc=(s * (lw / 2 - 0.0004), ld / 2 - 0.006 - i * 0.0034, 0.006)))
    g.append(slab("spawnkit_hingebar", (lw - 0.07, 0.012, 0.004), dark, loc=(0, hy + 0.004, bh - 0.001), corner=0.002, bevel=0.001))
    # keyboard: a function row, five rows of keys and a numeric keypad to their right
    p, top, z = 0.0172, hy - 0.022, bh
    main_w, pad_w, gap = 15 * p, 4 * p, 0.006
    x0 = -(main_w + gap + pad_w) / 2
    g.append(slab("spawnkit_well", (main_w + gap + pad_w + 0.008, 0.011 + 5 * p + 0.01, 0.0004), dark,
                  loc=(0, top - (0.011 + 5 * p) / 2, z), corner=0.003))
    def key(name, x, y, w, d):
        g.append(slab(name, (w - 0.0024, d - 0.0024, 0.0017), keys, loc=(x, y, z + 0.0004), bevel=0.0005, seg=1))
    for c in range(19):
        key(f"spawnkit_fkey{c}", x0 + (c + 0.5) * (main_w + gap + pad_w) / 19, top - 0.0055, (main_w + gap + pad_w) / 19, 0.011)
    for r in range(5):
        y = top - 0.011 - (r + 0.5) * p
        if r == 4:                                               # the bottom row: modifiers around a long space bar
            for c in (0, 1, 2, 3): key(f"spawnkit_key{r}_{c}", x0 + (c + 0.5) * p, y, p, p)
            key("spawnkit_space", x0 + 4 * p + 3 * p, y, 6 * p, p)
            for c in (10, 11, 12, 13, 14): key(f"spawnkit_key{r}_{c}", x0 + (c + 0.5) * p, y, p, p)
        else:
            for c in range(15): key(f"spawnkit_key{r}_{c}", x0 + (c + 0.5) * p, y, p, p)
        for c in range(4):
            key(f"spawnkit_num{r}_{c}", x0 + main_w + gap + (c + 0.5) * p, y, p, p)
    pad_y = top - 0.011 - 5 * p - 0.012 - 0.04
    g.append(slab("spawnkit_pad", (0.125, 0.08, 0.0003), mat("pad", (0.1, 0.105, 0.115), 0.3), loc=(x0 + main_w / 2, pad_y, z), corner=0.003))
    g.append(slab("spawnkit_power", (0.009, 0.004, 0.0012), keys, loc=(x0 + main_w + gap + 2 * p, hy - 0.009, z), corner=0.0015))
    # lid, opened about 112 degrees
    lh = 0.236
    hinge = Matrix.Translation((0, hy, bh + 0.002)) @ Matrix.Rotation(R(68), 4, "X")
    lid = slab("spawnkit_lid", (lw, lh, 0.0065), luna, corner=0.008, bevel=0.0015)
    lid.matrix_world = hinge @ Matrix.Translation((0, lh / 2, -0.0065))
    lip = slab("spawnkit_lip", (0.07, 0.006, 0.0085), luna, corner=0.0025, bevel=0.0012)
    lip.matrix_world = hinge @ Matrix.Translation((0, lh + 0.0015, -0.0072))
    bz = slab("spawnkit_bezel", (lw - 0.006, lh - 0.006, 0.0005), dark, corner=0.006)
    bz.matrix_world = hinge @ Matrix.Translation((0, lh / 2, 0))
    sw, sh = 0.3446, 0.2154                                      # 16:10
    scq = quad("spawnkit_screen", sw, sh, screen)
    scq.matrix_world = hinge @ Matrix.Translation((0, 0.0125 + sh / 2, 0.0008))
    cam = slab("spawnkit_webcam", (0.0025, 0.0025, 0.0003), glass, corner=0.0012)
    cam.matrix_world = hinge @ Matrix.Translation((0, lh - 0.0035, 0.0005))
    # the wordmark on the back of the lid, by the hinge corner, read from behind
    word = text("spawnkit_word", "LEGION", 0.011, mat("word", (0.32, 0.33, 0.35), 0.25, 1.0))
    word.matrix_world = hinge @ Matrix.Translation((lw / 2 - 0.03, 0.03, -0.0066)) @ Matrix.Rotation(R(180), 4, "Y")
    g += [lid, lip, bz, scq, cam, word]
    parent_all(g, (-0.42, 0.08, 0), R(22))

    # --- phone and board: phone-kvm ----------------------------------------------
    g = []
    pw, pd = 0.072, 0.156
    g.append(slab("kvm_phone", (pw, pd, 0.0082), mat("phone_body", (0.05, 0.055, 0.06), 0.3, 1.0), corner=0.011, bevel=0.0022))
    g.append(slab("kvm_glass", (pw - 0.003, pd - 0.003, 0.0004), glass, loc=(0, 0, 0.0082), corner=0.0098))
    g.append(quad("kvm_screen", pw - 0.008, pd - 0.01, phone_screen, loc=(0, 0, 0.0088)))
    bx, by = 0.105, -0.045
    g.append(slab("kvm_board", (0.052, 0.036, 0.0016), pcb, loc=(bx, by, 0.004), corner=0.003))
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.append(slab(f"kvm_foot{sx}{sy}", (0.005, 0.005, 0.004), white, loc=(bx + sx * 0.021, by + sy * 0.013, 0), corner=0.0024))
    g.append(slab("kvm_chip", (0.016, 0.016, 0.0022), dark, loc=(bx - 0.006, by + 0.002, 0.0056), bevel=0.0003, seg=1))
    g.append(slab("kvm_shield", (0.012, 0.014, 0.0024), alu, loc=(bx + 0.014, by + 0.004, 0.0056), bevel=0.0004, seg=1))
    g.append(slab("kvm_usb", (0.009, 0.0075, 0.0032), alu, loc=(bx, by - 0.0155, 0.0056), bevel=0.0008, seg=2))
    for i in range(8):
        g.append(slab(f"kvm_pin{i}", (0.0012, 0.0012, 0.004), gold, loc=(bx - 0.02 + i * 0.00254, by + 0.0145, 0.0056)))
    # cable from the phone's port (front edge) to the board's port
    g.append(slab("kvm_plug_a", (0.011, 0.016, 0.0055), white, loc=(0, -pd / 2 - 0.008, 0.0013), corner=0.002, bevel=0.001))
    g.append(slab("kvm_plug_b", (0.011, 0.016, 0.0055), white, loc=(bx, by - 0.027, 0.0045), corner=0.002, bevel=0.001))
    g.append(tube("kvm_cable", [(0, -pd / 2 - 0.016, 0.004), (0.02, -pd / 2 - 0.06, 0.002), (0.085, -pd / 2 - 0.055, 0.002), (bx, by - 0.035, 0.0072)], 0.0016, white))
    # camera on a stalk, looking down at the screen
    g.append(tube("kvm_stalk", [(bx + 0.018, by + 0.004, 0.006), (bx + 0.02, by + 0.02, 0.1), (bx - 0.03, by + 0.04, 0.125), (0.012, 0.012, 0.13)], 0.0022, steel))
    g.append(slab("kvm_cam", (0.026, 0.026, 0.012), dark, loc=(0.004, 0.008, 0.12), corner=0.004, bevel=0.0015))
    g.append(lathe("kvm_lens", [(0, -0.004), (0.0075, -0.004), (0.0075, 0), (0.0055, 0), (0.0055, -0.002), (0, -0.0022)], glass, loc=(0.004, 0.008, 0.12)))
    parent_all(g, (0.37, -0.12, 0), R(-14))

    # --- paper and pen: FormQL ---------------------------------------------------
    g = []
    for i, (dx, dy, rz) in enumerate(((0.006, 0.004, 4), (-0.004, -0.003, -2.5), (0, 0, 0))):
        g.append(slab(f"formql_sheet{i}", (0.148, 0.21, 0.00025), sheet, loc=(dx, dy, i * 0.0003), rot=(0, 0, R(rz))))
    pen = [lathe("formql_pen", [(0, 0), (0.0012, 0.001), (0.004, 0.014), (0.0046, 0.016), (0.0046, 0.125), (0.0052, 0.125), (0.0052, 0.138), (0.004, 0.14), (0, 0.14)], cobalt_gloss),
           lathe("formql_pentip", [(0, -0.0005), (0.0013, 0.001), (0.0041, 0.0142), (0, 0.0142)], alu)]
    for p in pen:
        p.matrix_world = Matrix.Translation((0.105, -0.03, 0.0052)) @ Matrix.Rotation(R(-28), 4, "Z") @ Matrix.Rotation(R(-90), 4, "X") @ Matrix.Translation((0, 0, -0.07))
    g += pen
    g.append(quad("formql_text", 0.148, 0.21, sheet, loc=(0, 0, 0.00115)))      # the page draws the formula here
    parent_all(g, (-0.11, -0.2, 0), R(9))

    # --- books: writing ----------------------------------------------------------
    g = []
    z = 0
    for i, (bw, bd, bh, cov, rz, dx) in enumerate(((0.175, 0.245, 0.03, cloth_a, 0, 0), (0.16, 0.23, 0.022, cloth_b, 7, 0.004), (0.135, 0.205, 0.016, cobalt, -5, -0.006))):
        Mb = Matrix.Translation((dx, 0, z)) @ Matrix.Rotation(R(rz), 4, "Z")
        parts = [slab(f"writing_cover{i}a", (bw, bd, 0.0025), cov, bevel=0.0008, seg=2),
                 slab(f"writing_cover{i}b", (bw, bd, 0.0025), cov, loc=(0, 0, bh - 0.0025), bevel=0.0008, seg=2),
                 slab(f"writing_spine{i}", (0.003, bd, bh), cov, loc=(-bw / 2 + 0.0015, 0, 0), bevel=0.001, seg=2),
                 slab(f"writing_pages{i}", (bw - 0.008, bd - 0.008, bh - 0.005), pages, loc=(0.001, 0, 0.0025))]
        for p in parts: p.matrix_world = Mb @ p.matrix_world
        g += parts; z += bh
    parent_all(g, (0.52, 0.2, 0), R(-8))

    # --- envelope: contact -------------------------------------------------------
    g = [slab("contact_envelope", (0.162, 0.114, 0.0012), kraft, bevel=0.0004, seg=1),
         slab("contact_stamp", (0.02, 0.024, 0.0002), cobalt, loc=(0.062, 0.036, 0.0012)),
         slab("contact_label", (0.07, 0.034, 0.0002), sheet, loc=(-0.012, -0.012, 0.0012))]
    g.append(quad("contact_text", 0.07, 0.034, sheet, loc=(-0.012, -0.012, 0.00165)))
    parent_all(g, (0.12, -0.25, 0), R(-13))

    # --- mug ---------------------------------------------------------------------
    # Hand-thrown stoneware by Roni Kol, signed R.K: a little oval, throwing rings, a wavy rim,
    # speckled oatmeal glaze that breaks brown at the rim and stops unevenly above a raw clay foot.
    def thrown(r, th, z):
        """Where the wheel and the hands left a point at radius r, angle th, height z."""
        r = r * (1 + 0.011 * math.cos(2 * th + 0.4) + 0.004 * math.sin(3 * th + 1.3))
        if 0.012 < z < 0.086: r += 0.00022 * math.sin(2 * math.pi * z / 0.0085)
        if z > 0.088: z += 0.0011 * math.sin(2 * th + 0.7) + 0.0005 * math.sin(5 * th + 2)
        return r, z
    outer = lambda z: 0.037 + (0.04 - 0.037) * (z - 0.003) / 0.087
    inner = lambda z: 0.0345 + (0.037 - 0.0345) * (z - 0.008) / 0.082
    GLAZE = 0.013                                                    # a profile row that becomes the glaze line
    prof = ([(0, 0), (0.034, 0), (0.037, 0.003), (outer(0.008), 0.008), (outer(GLAZE), GLAZE)]
            + [(outer(z), z) for z in (GLAZE + (0.09 - GLAZE) * i / 32 for i in range(1, 33))]
            + [(0.0385, 0.0915)] + [(inner(z), z) for z in (0.09 - 0.082 * i / 30 for i in range(31))] + [(0.032, 0.005), (0, 0.005)])
    speck = bpy.data.materials.new("glaze"); speck.use_nodes = True; nt = speck.node_tree
    b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.16; b.inputs["Coat Weight"].default_value = 0.5
    tc = nt.nodes.new("ShaderNodeTexCoord"); nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 700
    ramp = nt.nodes.new("ShaderNodeValToRGB"); ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (0.79, 0.74, 0.64, 1); ramp.color_ramp.elements[1].position = 0.68
    ramp.color_ramp.elements[1].color = (0.24, 0.15, 0.09, 1)
    nt.links.new(tc.outputs["Object"], nz.inputs["Vector"]); nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    rim, clay = mat("glaze_rim", (0.5, 0.36, 0.24), 0.2, coat=0.5), mat("clay", (0.5, 0.36, 0.26), 0.85)
    ink = mat("incised", (0.11, 0.06, 0.03), 0.45)
    mug = lathe("deco_mug", prof, speck, steps=64)
    me = mug.data
    for m in (rim, clay): me.materials.append(m)
    nominal = [(math.hypot(v.co.x, v.co.y), v.co.z) for v in me.vertices]
    for p in me.polygons:                                            # the lip breaks brown; below the glaze line is bare clay
        rz = [nominal[i] for i in p.vertices]
        if all(z >= 0.09 - 1e-6 for _, z in rz): p.material_index = 1
        elif all(z <= GLAZE + 1e-6 and (r > 0.0335 or z < 1e-6) for r, z in rz): p.material_index = 2
    for v, (r0, z0_) in zip(me.vertices, nominal):
        th = math.atan2(v.co.y, v.co.x); r, z = thrown(r0, th, z0_)
        if abs(z0_ - GLAZE) < 1e-6 and r0 > 0.0335:                  # where the dipped glaze stopped
            z = GLAZE + 0.0016 * math.sin(3 * th + 1) + 0.0006 * math.sin(7 * th)
        v.co.x, v.co.y, v.co.z = r * math.cos(th), r * math.sin(th), z
    # R.K, scratched in with a slight forward slant; strokes in mm, u along the wall, v up.
    strokes = [[(0, 0), (0, 12)], [(0, 12), (4.6, 11.7), (6.7, 9.4), (4.4, 6.7), (0.3, 6.5)], [(2.6, 6.5), (5.2, 2.9), (7.7, -0.3)],
               [(10.1, 0.5), (10.7, 0.7)], [(13, 0), (13.1, 12)], [(19.4, 12.1), (16, 8.6), (13.4, 5.6)], [(15.1, 7.3), (17.6, 3.2), (20.1, -0.2)]]
    face, z0 = R(50), 0.03                                           # the side that faces the room
    def on_wall(u, v):
        u = (u - 10 + 0.16 * v) / 1000; z = z0 + v / 1000
        th = face + u / outer(z); r, z = thrown(outer(z), th, z); r -= 0.0001                 # sunk into the wall: a scratched line, not a wire
        return (r * math.cos(th), r * math.sin(th), z)
    sign = [tube(f"deco_sign{i}", [on_wall(*p) for p in s], 0.00042, ink, ring=1, along=5) for i, s in enumerate(strokes)]
    coffee = lathe("deco_coffee", [(0, 0.07), (0.0356, 0.07)], mat("coffee", (0.012, 0.006, 0.003), 1.0), steps=64)
    for v in coffee.data.vertices:                                   # the surface follows the oval wall
        th = math.atan2(v.co.y, v.co.x); r = thrown(math.hypot(v.co.x, v.co.y), th, 0.07)[0]
        v.co.x, v.co.y = r * math.cos(th), r * math.sin(th)
    g = [mug, *sign, coffee,
         tube("deco_handle", [(0.0385, 0, 0.073), (0.06, 0.001, 0.071), (0.0675, -0.0008, 0.052), (0.064, 0.0006, 0.031), (0.0375, 0, 0.021)], 0.0052, speck, ring=3, along=10)]
    parent_all(g, (-0.58, -0.2, 0), R(-140))

    # --- the carving sits where the real one goes; build.py imports it -----------

    # --- light -------------------------------------------------------------------
    sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 6.5; sun.angle = R(1.6); sun.color = (1.0, 0.74, 0.44)
    so = bpy.data.objects.new("sun", sun); sc.collection.objects.link(so)
    d = Vector((0.8, 0.27, -0.46)).normalized()
    so.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1.0, 0.84, 0.62, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 1.0

    cam = bpy.data.cameras.new("cam"); cam.lens = 40; cam.sensor_width = 36
    co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co)
    co.location = (0.04, -1.5, 0.72)
    co.rotation_euler = (Vector((0.0, 0.0, 0.03)) - co.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    for o in bpy.data.objects:
        if o.name.endswith("_text"): o.hide_render = True     # drawn by the page, so it must not shade the bake
    return sc
