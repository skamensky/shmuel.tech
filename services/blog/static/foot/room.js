// The home office the foot sits in, all procedural: an oak desk against a plaster wall, a laptop with code on
// its screen, a mouse, a mug, a notebook, a lamp, a plant, a shelf of books, a framed print, a window with
// curtains, a chair and a rug. Units are metres; the desk surface is y = 0, the foot stands at the origin with
// its toes towards +Z, the back wall is at z = -0.48 and the window is in the right-hand wall (x = 1.6).
//
// Geometry is built at once; textures are painted in a worker (textures.js) and dropped in as they arrive, each
// material starting in its texture's average colour. `changed()` is called after each arrival.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";

export const ROOM = { min: new THREE.Vector3(-2.2, -0.75, -0.48), max: new THREE.Vector3(1.6, 1.95, 3.2) };
const WINDOW = { z: 0.55, y: 0.95, w: 1.1, h: 1.4 };

const SIZES = { oak: [2048, 1024], floor: [1024, 1024], plaster: [512, 512], leaf: [128, 512], rug: [1024, 1024],
  screen: [1600, 1000], keys: [1520, 640], print: [800, 1000], sky: [512, 640] };

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function buildRoom(maxAnisotropy, changed) {
  const room = new THREE.Group();
  const rand = rng(3);
  const shade = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const mesh = (geo, mat, [x, y, z] = [0, 0, 0], parent = room) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const rod = (a, b, r, mat, parent = room) => {  // a cylinder between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const m = mesh(new THREE.CylinderGeometry(r, r, len, 16), mat, [0, 0, 0], parent);
    m.position.copy(A).add(B).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize());
    return m;
  };

  // Textures from the worker. Each request names the material slot it fills.
  const worker = new Worker(new URL("./textures.js", import.meta.url));
  const waiting = {};
  let outstanding = 0;
  worker.onmessage = ({ data: { name, width, height, data } }) => {
    const t = new THREE.DataTexture(data, width, height);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = maxAnisotropy;
    t.needsUpdate = true;
    for (const [mat, slot, repeat] of waiting[name]) {
      const tt = repeat ? t.clone() : t;
      if (repeat) { tt.repeat.set(...repeat); tt.needsUpdate = true; }
      mat[slot] = tt;
      if (slot === "map" && !mat.userData.tinted) mat.color.setScalar(mat.userData.gain ?? 1);
      if (slot === "emissiveMap") mat.emissive.set("#ffffff");
      mat.needsUpdate = true;
    }
    if (--outstanding === 0) worker.terminate();
    changed();
  };
  const want = (name, mat, slot = "map", repeat = null) => {
    if (!waiting[name]) {
      waiting[name] = [];
      outstanding++;
      const [width, height] = SIZES[name];
      worker.postMessage({ name, width, height });
    }
    waiting[name].push([mat, slot, repeat]);
    return mat;
  };

  // The room: plaster walls, a white ceiling, smoked-oak floorboards, white skirting.
  const { min, max } = ROOM, size = max.clone().sub(min), mid = max.clone().add(min).multiplyScalar(0.5);
  const wall = new THREE.MeshStandardMaterial({ color: "#dcd3c6", roughness: 0.92, side: THREE.BackSide });
  wall.userData.tinted = true;  // the plaster texture only mottles the wall's own colour
  want("plaster", wall, "map", [3, 2]);
  const ceiling = new THREE.MeshStandardMaterial({ color: "#f1eee9", roughness: 0.95, side: THREE.BackSide });
  const boards = want("floor", new THREE.MeshStandardMaterial({ color: "#5a4535", roughness: 0.55, side: THREE.BackSide }), "map", [2.6, 1.8]);
  const shell = mesh(new THREE.BoxGeometry(size.x, size.y, size.z), [wall, wall, ceiling, boards, wall, wall], mid.toArray());
  shell.receiveShadow = true;
  const trim = new THREE.MeshStandardMaterial({ color: "#efebe4", roughness: 0.6 });
  for (const [sx, sz, x, z] of [[size.x, 0.015, mid.x, min.z + 0.0075], [0.015, size.z, min.x + 0.0075, mid.z], [0.015, size.z, max.x - 0.0075, mid.z]]) {
    mesh(new THREE.BoxGeometry(sx, 0.09, sz), trim, [x, min.y + 0.045, z]).receiveShadow = true;
  }

  // The window in the right-hand wall: white frame and cross bars, a sill, bright sky, linen curtains.
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color("#e8eef4").multiplyScalar(1.8) });
  glass.userData.gain = 1.8;  // brighter than white, so the window reads as daylight
  want("sky", glass);
  const pane = mesh(new THREE.PlaneGeometry(WINDOW.w, WINDOW.h), glass, [max.x - 0.002, WINDOW.y, WINDOW.z]);
  pane.rotation.y = -Math.PI / 2;
  const frame = new THREE.MeshStandardMaterial({ color: "#f3f1ec", roughness: 0.45 });
  const bar = (sy, sz, y, z) => mesh(new THREE.BoxGeometry(0.07, sy, sz), frame, [max.x - 0.035, y, z]);
  bar(0.06, WINDOW.w + 0.12, WINDOW.y + WINDOW.h / 2 + 0.03, WINDOW.z);
  bar(0.06, WINDOW.w + 0.12, WINDOW.y - WINDOW.h / 2 - 0.03, WINDOW.z);
  bar(WINDOW.h, 0.06, WINDOW.y, WINDOW.z - WINDOW.w / 2 - 0.03);
  bar(WINDOW.h, 0.06, WINDOW.y, WINDOW.z + WINDOW.w / 2 + 0.03);
  bar(WINDOW.h, 0.03, WINDOW.y, WINDOW.z);
  bar(0.03, WINDOW.w, WINDOW.y + 0.15, WINDOW.z);
  mesh(new THREE.BoxGeometry(0.16, 0.03, WINDOW.w + 0.3), frame, [max.x - 0.08, WINDOW.y - WINDOW.h / 2 - 0.075, WINDOW.z]);
  const linen = new THREE.MeshStandardMaterial({ color: "#e7dfd2", roughness: 0.95, side: THREE.DoubleSide, transparent: true, opacity: 0.93 });
  for (const side of [-1, 1]) {  // gathered panels: a plane with soft folds
    const g = new THREE.PlaneGeometry(0.42, 2.25, 48, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.025 * Math.sin(p.getX(i) * 52 + side) + 0.012 * Math.sin(p.getX(i) * 131));
    g.computeVertexNormals();
    const c = mesh(g, linen, [max.x - 0.1, max.y - 1.15 - 0.03, WINDOW.z + side * (WINDOW.w / 2 + 0.2)]);
    c.rotation.y = -Math.PI / 2;
    c.receiveShadow = true;
  }
  rod([max.x - 0.1, max.y - 0.03, WINDOW.z - 1.05], [max.x - 0.1, max.y - 0.03, WINDOW.z + 1.05], 0.008,
    new THREE.MeshStandardMaterial({ color: "#2b2926", metalness: 0.8, roughness: 0.4 }));

  // Soft daylight from the window glass itself (the sun is the scene's key light).
  RectAreaLightUniformsLib.init();
  const sky = new THREE.RectAreaLight("#eaf0f8", 3.2, WINDOW.w, WINDOW.h);
  sky.position.set(max.x - 0.01, WINDOW.y, WINDOW.z);
  sky.lookAt(0, WINDOW.y, WINDOW.z);
  room.add(sky);

  // The desk: a 1.5 × 0.75 m oak top, 3 cm thick, on four black steel legs.
  const oak = want("oak", new THREE.MeshPhysicalMaterial({ color: "#b48d63", roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35 }));
  shade(mesh(new RoundedBoxGeometry(1.5, 0.03, 0.75, 3, 0.004), oak, [-0.2, -0.015, -0.1]));
  const steel = new THREE.MeshStandardMaterial({ color: "#26241f", metalness: 0.7, roughness: 0.42 });
  for (const [x, z] of [[-0.91, -0.43], [0.51, -0.43], [-0.91, 0.23], [0.51, 0.23]]) shade(mesh(new THREE.BoxGeometry(0.035, 0.72, 0.035), steel, [x, -0.39, z]));
  shade(mesh(new THREE.BoxGeometry(1.39, 0.06, 0.02), steel, [-0.2, -0.06, -0.43]));

  // The laptop: a 31 × 22 cm aluminium body, lid open about 110°, a code editor on the screen.
  const alu = new THREE.MeshStandardMaterial({ color: "#c4c6ca", metalness: 1, roughness: 0.32 });
  const laptop = new THREE.Group();
  const W = 0.312, D = 0.221, T = 0.011;
  mesh(new RoundedBoxGeometry(W, T, D, 4, 0.004), alu, [0, T / 2, 0], laptop);
  const kh = 0.27 * 6.4 / 15.2;
  mesh(new THREE.PlaneGeometry(0.27, kh), want("keys", new THREE.MeshStandardMaterial({ color: "#5c5e62", metalness: 0.4, roughness: 0.55 })),
    [0, T + 0.0002, -D / 2 + 0.018 + kh / 2], laptop).rotation.x = -Math.PI / 2;
  mesh(new THREE.PlaneGeometry(0.13, 0.08), new THREE.MeshStandardMaterial({ color: "#b3b5b9", metalness: 1, roughness: 0.22 }),
    [0, T + 0.0002, D / 2 - 0.055], laptop).rotation.x = -Math.PI / 2;
  const hinge = new THREE.Group();
  hinge.position.set(0, T, -D / 2 + 0.003);
  hinge.rotation.x = -0.36;
  mesh(new RoundedBoxGeometry(W, D, 0.006, 4, 0.0025), alu, [0, D / 2, -0.003], hinge);
  mesh(new THREE.PlaneGeometry(W - 0.006, D - 0.006), new THREE.MeshPhysicalMaterial({ color: "#0b0b0c", roughness: 0.08, clearcoat: 1 }), [0, D / 2, 0.0002], hinge);
  const display = want("screen", new THREE.MeshStandardMaterial({ color: "#000000", emissive: "#2a2e36", emissiveIntensity: 0.9, roughness: 0.1 }), "emissiveMap");
  mesh(new THREE.PlaneGeometry(W - 0.022, (W - 0.022) * 0.625), display, [0, D / 2 + 0.003, 0.0004], hinge);
  laptop.add(hinge);
  laptop.position.set(-0.37, 0, -0.13);
  laptop.rotation.y = 0.28;
  room.add(shade(laptop));
  const cable = new THREE.CatmullRomCurve3([[-0.53, 0.005, -0.12], [-0.6, 0.003, -0.18], [-0.64, 0.003, -0.36], [-0.66, 0.002, -0.45],
    [-0.665, -0.03, -0.476], [-0.67, -0.4, -0.474], [-0.7, -0.74, -0.45]].map((p) => new THREE.Vector3(...p)));
  shade(mesh(new THREE.TubeGeometry(cable, 120, 0.0018, 8), new THREE.MeshStandardMaterial({ color: "#eeeeec", roughness: 0.5 })));

  // The mouse: a low white shell just right of the laptop.
  const mouse = mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: "#ecebe7", roughness: 0.3, clearcoat: 0.6 }), [-0.145, 0.001, -0.05]);
  mouse.scale.set(0.029, 0.013, 0.056);
  mouse.rotation.y = 0.18;
  shade(mouse);

  // A charcoal stoneware mug of coffee, left of the laptop.
  const glaze = new THREE.MeshPhysicalMaterial({ color: "#3b3f42", roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
  const cup = [[0, 0], [0.036, 0], [0.04, 0.004], [0.042, 0.09], [0.0415, 0.095], [0.0385, 0.095], [0.0375, 0.008], [0, 0.008]];
  const mug = new THREE.Group();
  mesh(new THREE.LatheGeometry(cup.map(([r, y]) => new THREE.Vector2(r, y)), 64), glaze, [0, 0, 0], mug);
  const handle = mesh(new THREE.TorusGeometry(0.024, 0.0065, 16, 40, Math.PI), glaze, [0.04, 0.05, 0], mug);
  handle.rotation.z = -Math.PI / 2;
  mesh(new THREE.CircleGeometry(0.0378, 48), new THREE.MeshPhysicalMaterial({ color: "#1f130b", roughness: 0.05, clearcoat: 1 }), [0, 0.072, 0], mug).rotation.x = -Math.PI / 2;
  mug.position.set(-0.64, 0, 0.1);
  mug.rotation.y = 2.2;
  room.add(shade(mug));

  // A closed notebook, kraft cover with a black elastic, and a pen on it; back right of the desk.
  const book = new THREE.Group();
  mesh(new RoundedBoxGeometry(0.148, 0.014, 0.21, 2, 0.003), new THREE.MeshStandardMaterial({ color: "#a98a63", roughness: 0.85 }), [0, 0.007, 0], book);
  mesh(new THREE.BoxGeometry(0.004, 0.0145, 0.212), new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.7 }), [0.055, 0.007, 0], book);
  rod([-0.04, 0.0175, -0.07], [-0.025, 0.0175, 0.075], 0.0045, new THREE.MeshPhysicalMaterial({ color: "#1b1b1c", roughness: 0.3, clearcoat: 0.8 }), book);
  book.position.set(0.2, 0, -0.17);
  book.rotation.y = -0.35;
  room.add(shade(book));

  // An architect's lamp, black, at the back right, its warm bulb aimed at the desk.
  const black = new THREE.MeshStandardMaterial({ color: "#1d1c1a", metalness: 0.3, roughness: 0.5 });
  const lamp = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.016, 48), black, [0, 0.008, 0], lamp);
  const elbow = [-0.03, 0.33, -0.06], head = [-0.17, 0.4, 0.07];
  rod([0, 0.016, 0], elbow, 0.0055, black, lamp);
  rod([0.012, 0.016, 0.004], [elbow[0] + 0.012, elbow[1], elbow[2] + 0.004], 0.0025, black, lamp);
  rod(elbow, head, 0.0055, black, lamp);
  mesh(new THREE.SphereGeometry(0.011, 16, 12), black, elbow, lamp);
  const aim = new THREE.Vector3(0.02, 0, 0);  // the foot
  const hood = new THREE.Group();
  hood.position.set(...head);
  hood.lookAt(aim.clone().sub(new THREE.Vector3(0.45, 0, -0.33)));  // in the lamp's frame, placed below
  const cone = new THREE.CylinderGeometry(0.065, 0.022, 0.11, 48, 1, true);
  cone.rotateX(Math.PI / 2);
  cone.translate(0, 0, 0.055);
  mesh(cone, black, [0, 0, 0], hood);
  mesh(cone, new THREE.MeshStandardMaterial({ color: "#eae6de", roughness: 0.6, side: THREE.BackSide }), [0, 0, 0], hood);
  mesh(new THREE.SphereGeometry(0.022, 24, 16), new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffd7a0", emissiveIntensity: 6 }), [0, 0, 0.055], hood);
  lamp.add(hood);
  lamp.position.set(0.45, 0, -0.33);
  room.add(lamp);
  const bulb = new THREE.SpotLight("#ffc488", 0.5, 0, 0.8, 0.9, 2);
  bulb.position.set(0.45 + head[0], head[1] - 0.01, -0.33 + head[2]);
  bulb.target.position.copy(aim);
  bulb.castShadow = true;
  bulb.shadow.mapSize.set(1024, 1024);
  bulb.shadow.camera.near = 0.03;
  bulb.shadow.bias = -0.0006;
  bulb.shadow.radius = 6;
  room.add(bulb, bulb.target);
  shade(lamp);
  hood.children.forEach((m) => { m.castShadow = false; });  // the bulb's own hood must not shadow its light

  // A snake plant in a terracotta pot, far left of the desk.
  const pot = new THREE.Group();
  const profile = [[0, 0.003], [0.052, 0], [0.056, 0.004], [0.072, 0.12], [0.078, 0.122], [0.079, 0.135], [0.072, 0.136], [0.066, 0.124], [0, 0.124]];
  mesh(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 64), new THREE.MeshStandardMaterial({ color: "#b26a48", roughness: 0.88, side: THREE.DoubleSide }), [0, 0, 0], pot);
  mesh(new THREE.CircleGeometry(0.067, 32), new THREE.MeshStandardMaterial({ color: "#2e2219", roughness: 1 }), [0, 0.118, 0], pot).rotation.x = -Math.PI / 2;
  const blade = want("leaf", new THREE.MeshStandardMaterial({ color: "#3d5a35", roughness: 0.5, side: THREE.DoubleSide }));
  for (let k = 0; k < 11; k++) {
    const h = 0.26 + 0.24 * rand(), wd = 0.032 + 0.018 * rand(), bend = 0.04 + 0.06 * rand(), rows = 16;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, half = wd / 2 * Math.sin(Math.PI * (0.12 + 0.88 * t)) ** 0.7 * (t < 0.96 ? 1 : (1 - t) * 25), z = bend * t * t;
      pos.push(-half, h * t, z, 0, h * t, z + 0.18 * half, half, h * t, z);
      uv.push(0, t, 0.5, t, 1, t);
      if (r) for (const [a, b] of [[0, 1], [1, 2]]) { const o = (r - 1) * 3; idx.push(o + a, o + b, o + 3 + a, o + b, o + 3 + b, o + 3 + a); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const leaf = mesh(g, blade, [0.04 * (rand() - 0.5), 0.11, 0.04 * (rand() - 0.5)], pot);
    leaf.rotation.set(0, rand() * Math.PI * 2, 0, "YXZ");
    leaf.rotation.x = -0.05 - 0.15 * rand();
  }
  pot.position.set(-0.83, 0, -0.32);
  room.add(shade(pot));

  // A wall shelf above the laptop: books, a stack lying flat, a small white vase.
  const shelf = new THREE.Group();
  mesh(new RoundedBoxGeometry(0.78, 0.024, 0.2, 2, 0.003), oak, [0, 0, 0], shelf);
  for (const x of [-0.3, 0.3]) {
    mesh(new THREE.BoxGeometry(0.012, 0.004, 0.17), black, [x, -0.014, 0.0], shelf);
    mesh(new THREE.BoxGeometry(0.012, 0.09, 0.004), black, [x, -0.057, -0.098], shelf);
  }
  const spines = ["#7a3b2e", "#2f4858", "#c9b79c", "#3d5a45", "#d8c8a8", "#1f1f1f", "#8c6d46", "#5b4a6b", "#b4482f", "#e1dbcf", "#344a3a"];
  let bx = -0.37;
  spines.forEach((col, i) => {
    const t = 0.016 + 0.022 * rand(), hh = 0.17 + 0.07 * rand(), d = 0.13 + 0.035 * rand();
    const b = mesh(new RoundedBoxGeometry(t, hh, d, 2, 0.0015), new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 }), [bx + t / 2, 0.012 + hh / 2, -0.1 + d / 2 + 0.01], shelf);
    if (i === spines.length - 1) { b.rotation.z = -0.28; b.position.x += 0.03; b.position.y -= 0.004; }
    bx += t + 0.001;
  });
  let sy = 0.012;
  for (const [col, t] of [["#2c3e50", 0.028], ["#cbb89a", 0.022], ["#6b2e25", 0.018]]) {
    mesh(new RoundedBoxGeometry(0.16, t, 0.12, 2, 0.0015), new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 }), [0.08, sy + t / 2, -0.01], shelf).rotation.y = 0.08 * (rand() - 0.5);
    sy += t;
  }
  const vase = [[0, 0], [0.03, 0], [0.04, 0.05], [0.036, 0.1], [0.018, 0.14], [0.016, 0.16], [0.02, 0.165], [0, 0.165]];
  mesh(new THREE.LatheGeometry(vase.map(([r, y]) => new THREE.Vector2(r, y)), 48), new THREE.MeshPhysicalMaterial({ color: "#ece8e1", roughness: 0.55, clearcoat: 0.3, side: THREE.DoubleSide }), [0.28, 0.012, 0], shelf);
  shelf.position.set(-0.32, 0.44, min.z + 0.1);
  room.add(shade(shelf));

  // A framed print on the back wall, right of the shelf.
  const art = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: "#2a211b", roughness: 0.6 });
  for (const [w, h, x, y] of [[0.44, 0.022, 0, 0.269], [0.44, 0.022, 0, -0.269], [0.022, 0.56, -0.209, 0], [0.022, 0.56, 0.209, 0]]) mesh(new THREE.BoxGeometry(w, h, 0.024), wood, [x, y, 0.012], art);
  mesh(new THREE.PlaneGeometry(0.398, 0.518), new THREE.MeshStandardMaterial({ color: "#f5f2ec", roughness: 0.9 }), [0, 0, 0.004], art);
  mesh(new THREE.PlaneGeometry(0.28, 0.35), want("print", new THREE.MeshStandardMaterial({ color: "#c99b77", roughness: 0.9 })), [0, 0.01, 0.005], art);
  art.position.set(0.42, 0.5, min.z + 0.001);
  room.add(shade(art));

  // A grey office chair, pushed back and turned, left of the desk's front edge.
  const fabric = new THREE.MeshStandardMaterial({ color: "#45474a", roughness: 0.95 });
  const chair = new THREE.Group();
  const baseY = -0.69;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3;
    rod([0, baseY + 0.02, 0], [x, baseY, z], 0.014, steel, chair);
    const wheel = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 20), black, [x, -0.725, z], chair);
    wheel.rotation.set(0, a, Math.PI / 2, "YXZ");
  }
  rod([0, baseY + 0.02, 0], [0, -0.33, 0], 0.022, steel, chair);
  mesh(new RoundedBoxGeometry(0.48, 0.075, 0.46, 4, 0.03), fabric, [0, -0.29, 0], chair);
  const back = mesh(new RoundedBoxGeometry(0.45, 0.48, 0.06, 4, 0.03), fabric, [0, 0.0, 0.25], chair);
  back.rotation.x = -0.12;
  rod([0, -0.28, 0.2], [0, -0.15, 0.27], 0.02, steel, chair);
  chair.position.set(-0.55, 0, 0.72);
  chair.rotation.y = 0.5;
  room.add(shade(chair));

  // A rug under the chair.
  const rugMesh = mesh(new THREE.PlaneGeometry(1.7, 1.15), want("rug", new THREE.MeshStandardMaterial({ color: "#d5ccbb", roughness: 1 })), [-0.25, min.y + 0.004, 0.6]);
  rugMesh.rotation.x = -Math.PI / 2;
  rugMesh.receiveShadow = true;

  return room;
}
