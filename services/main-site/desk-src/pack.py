"""blender -b --factory-startup --python pack.py -- BAKED PUBLIC

Turns what `build.py -- bake` exported into what the page loads, in the order it loads it:

  desk.glb          every shape in the scene with small, soft pictures: the only file the page
                    waits for, so the scene is up after a few hundred kilobytes
  desk/NAME.webp    the full pictures, NAME-s.webp for phones; each sharpens its part of the
                    scene when it arrives
  foot.glb          the carving at full detail, foot-s.glb for phones

Shapes are stored the way KHR_mesh_quantization allows: positions as 16-bit integers scaled
into each mesh's box, normals as 8-bit and texture coordinates as 16-bit. three.js reads that
directly, with no decoder to download, and it is half the size of 32-bit floats before the
server compresses it.
"""
import bpy, json, os, struct, sys, tempfile
import numpy as np

src, out = sys.argv[sys.argv.index("--") + 1:]
SOFT = 8          # the first pictures are this many times smaller on each side
SOFT_MIN = 128


def read(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    j = json.loads(b[20:20 + n])
    return j, b[20 + n + 8:]


def view(j, bin_, i):
    v = j["bufferViews"][i]; o = v.get("byteOffset", 0)
    return bin_[o:o + v["byteLength"]]


def accessor(j, bin_, i):
    a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]
    n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    dt = np.dtype({5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a["componentType"]])
    stride = v.get("byteStride", n * dt.itemsize)
    raw = np.frombuffer(bin_, np.uint8, a["count"] * stride, v.get("byteOffset", 0) + a.get("byteOffset", 0))
    return np.ndarray((a["count"], n), dt, raw, 0, (stride, dt.itemsize)).copy()


def trs(node):
    """The node's own transform as a 4x4 matrix."""
    if "matrix" in node: return np.array(node["matrix"], float).reshape(4, 4).T
    x, y, z, w = node.get("rotation", (0, 0, 0, 1))
    r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4); m[:3, :3] = r * np.array(node.get("scale", (1, 1, 1))); m[:3, 3] = node.get("translation", (0, 0, 0))
    return m


def picture(data, name, factor, quality=82):
    """A webp scaled down by factor, through Blender so the build needs nothing else."""
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, name + ".webp"); open(p, "wb").write(data)
        im = bpy.data.images.load(p); im.colorspace_settings.name = "Non-Color"   # keep the stored values as they are
        w, h = im.size; im.scale(max(SOFT_MIN, w // factor), max(SOFT_MIN, h // factor))
        q = os.path.join(d, "out.webp"); im.file_format = "WEBP"
        sc = bpy.context.scene; sc.render.image_settings.file_format = "WEBP"; sc.render.image_settings.quality = quality
        im.save(filepath=q, quality=quality); bpy.data.images.remove(im)
        return open(q, "rb").read()


def pack(path, j, bin_, image_bytes):
    """Write j as a GLB with quantized shapes; image_bytes(name, data) gives each picture's stored bytes."""
    parts, views, accs = [], [], []
    def put(data, **kw):
        off = sum(len(p) for p in parts); parts.append(data + b"\0" * (-len(data) % 4))
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data), **kw}); return len(views) - 1
    def acc(data, ctype, typ, count, stride=None, target=34962, **kw):
        accs.append({"bufferView": put(data, **({"byteStride": stride} if stride else {}), target=target),
                     "componentType": ctype, "type": typ, "count": count, **kw}); return len(accs) - 1

    users = {}
    for ni, node in enumerate(j["nodes"]):
        if "mesh" in node: users.setdefault(node["mesh"], []).append(ni)
    for mi, mesh in enumerate(j["meshes"]):
        assert len(users.get(mi, [])) == 1, f"mesh {mesh['name']} is used by {len(users.get(mi, []))} nodes"
        lo = np.min([accessor(j, bin_, p["attributes"]["POSITION"]).min(0) for p in mesh["primitives"]], 0)
        hi = np.max([accessor(j, bin_, p["attributes"]["POSITION"]).max(0) for p in mesh["primitives"]], 0)
        c, s = (lo + hi) / 2, max(float((hi - lo).max()) / 2, 1e-6)    # one scale for all axes keeps normals right
        for p in mesh["primitives"]:
            at = p["attributes"]; new = {}
            pos = np.round((accessor(j, bin_, at.pop("POSITION")) - c) / s * 32767).clip(-32767, 32767).astype(np.int16)
            q = np.zeros((len(pos), 4), np.int16); q[:, :3] = pos
            new["POSITION"] = acc(q.tobytes(), 5122, "VEC3", len(pos), 8, normalized=True,
                                  min=pos.min(0).tolist(), max=pos.max(0).tolist())
            if "NORMAL" in at:
                nrm = accessor(j, bin_, at.pop("NORMAL")); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True).clip(1e-9)
                q = np.zeros((len(nrm), 4), np.int8); q[:, :3] = np.round(nrm * 127)
                new["NORMAL"] = acc(q.tobytes(), 5120, "VEC3", len(nrm), 4, normalized=True)
            for k in [k for k in at if k.startswith("TEXCOORD_")]:
                uv = accessor(j, bin_, at.pop(k)); assert uv.min() >= 0 and uv.max() <= 1, f"{mesh['name']} {k} leaves 0..1"
                new[k] = acc(np.round(uv * 65535).astype(np.uint16).tobytes(), 5123, "VEC2", len(uv), normalized=True)
            assert not at, f"{mesh['name']} has attributes this does not pack: {list(at)}"
            p["attributes"] = new
            idx = accessor(j, bin_, p["indices"]).ravel()
            small = idx.max() < 65536
            p["indices"] = acc(idx.astype(np.uint16 if small else np.uint32).tobytes(), 5123 if small else 5125, "SCALAR", len(idx), target=34963)
        node = j["nodes"][users[mi][0]]
        undo = np.eye(4) * s; undo[3, 3] = 1; undo[:3, 3] = c
        m = trs(node) @ undo
        for k in ("translation", "rotation", "scale"): node.pop(k, None)
        node["matrix"] = m.T.ravel().tolist()
    for im in j.get("images", []):
        data = image_bytes(im["name"], view(j, bin_, im["bufferView"]))
        im["bufferView"] = put(data); views[-1].pop("target", None)
    blob = b"".join(parts)
    j["bufferViews"], j["accessors"], j["buffers"] = views, accs, [{"byteLength": len(blob)}]
    for k in ("extensionsUsed", "extensionsRequired"): j[k] = sorted(set(j.get(k, [])) | {"KHR_mesh_quantization"})
    js = json.dumps(j, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)
    print(f"{os.path.basename(path)}: {os.path.getsize(path):,} bytes", flush=True)


os.makedirs(os.path.join(out, "desk"), exist_ok=True)
full, full_bin = read(os.path.join(src, "desk.glb"))
phone, phone_bin = read(os.path.join(src, "desk-s.glb"))
for im in full["images"]:                              # the sharp pictures, as their own files
    open(os.path.join(out, "desk", im["name"] + ".webp"), "wb").write(view(full, full_bin, im["bufferView"]))
for im in phone["images"]:
    name = im["name"].removeprefix("s_")
    open(os.path.join(out, "desk", name + "-s.webp"), "wb").write(view(phone, phone_bin, im["bufferView"]))
pack(os.path.join(out, "desk.glb"), full, full_bin, lambda name, data: picture(data, name, SOFT))
for name in ("foot.glb", "foot-s.glb"):
    j, b = read(os.path.join(src, name))
    pack(os.path.join(out, name), j, b, lambda name, data: data)
