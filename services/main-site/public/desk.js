// The desk. Every bit of light here was path-traced ahead of time into the textures
// (see ../desk-src), so the page only draws textured triangles: no lights, no shadows,
// no post-processing, and nothing is drawn at all while the view is still.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const boot = window.desk, root = document.documentElement;
const PAGE = { spawnkit: "spawn-kit", kvm: "phone-kvm", formql: "form-ql", foot: "carved-foot", writing: "writing", contact: "contact" };
const HOT = { "spawn-kit": "spawnkit", "phone-kvm": "kvm", "form-ql": "formql", "form-ql-advanced": "formql", "carved-foot": "foot", writing: "writing", contact: "contact" };
const LABEL = { spawnkit: "spawn-kit", kvm: "phone-kvm", formql: "form-ql", foot: "carved foot", writing: "writing", contact: "contact" };
const FROM = { spawnkit: [0.41, 0.42, 0.91], kvm: [-0.25, 1.0, 0.75], formql: [0.12, 1.2, 0.55], foot: [0.45, 0.5, 1], writing: [-0.35, 0.8, 0.9], contact: [-0.18, 1.2, 0.55] };
const MONO = '"SF Mono", ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';

if (document.readyState === "loading") await new Promise(r => addEventListener("DOMContentLoaded", r, { once: true }));
const stage = document.getElementById("stage"), tags = document.getElementById("tags");

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch { boot.plain(); throw new Error("no WebGL"); }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NoToneMapping;               // the bake already went through the film curve
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 20);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.09, rotateSpeed: 0.55, zoomSpeed: 0.8, screenSpacePanning: true,
  minDistance: 0.22, maxDistance: 3, minPolarAngle: 0.35, maxPolarAngle: 1.47, minAzimuthAngle: -1.05, maxAzimuthAngle: 1.05 });

// ---------------------------------------------------------------- what the screens and paper show
function canvas(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}
const terminal = () => canvas(1280, 800, (g, w, h) => {
  g.fillStyle = "#0b1210"; g.fillRect(0, 0, w, h);
  g.font = `500 40px ${MONO}`; g.textBaseline = "top";
  const rows = [["$ ", "home-config build"], ["", "building the Home Manager generation"],
    ["ok ", "packages  shell  dotfiles  desktop"], ["", ""], ["$ ", "host-config service-apply"],
    ["ok ", "system packages"], ["ok ", "drivers"], ["ok ", "daemons"], ["", "changed=1  failed=0"], ["", ""], ["$ ", "\u2588"]];
  rows.forEach(([a, b], i) => {
    const y = 70 + i * 62; g.fillStyle = a === "$ " ? "#6f8cff" : "#5fd38d"; g.fillText(a, 64, y);
    g.fillStyle = a === "$ " ? "#f3f5f2" : a ? "#c9d3ce" : "#8b9893"; g.fillText(b, 64 + g.measureText(a).width, y);
  });
});
const phone = () => canvas(540, 1200, (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, "#1b2a6b"); sky.addColorStop(1, "#0d1330");
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = "#f3f5f2"; g.font = `600 30px ${MONO}`; g.fillText("9:41", 40, 60);
  g.font = "300 120px Georgia, serif"; g.fillText("9:41", 40, 250);
  const tint = ["#f3f5f2", "#6f8cff", "#5fd38d", "#f2c14e", "#e2725b", "#c9d3ce", "#9aa7ff", "#f3f5f2"];
  for (let i = 0; i < 16; i++) {
    const x = 46 + (i % 4) * 122, y = 420 + (i >> 2) * 150;
    g.fillStyle = tint[(i * 5) % 8]; g.globalAlpha = 0.92; g.beginPath(); g.roundRect(x, y, 84, 84, 22); g.fill();
  }
  g.globalAlpha = 1; g.lineWidth = 7; g.strokeStyle = "#f3f5f2";
  g.beginPath(); g.arc(46 + 122 + 42, 420 + 150 + 42, 62, 0, 7); g.stroke();   // where the agent is about to tap
});
const formula = () => canvas(888, 1260, (g, w, h) => {
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#101a17"; g.font = `600 30px ${MONO}`; g.fillText("customer_priority", 84, 150);
  g.fillStyle = "#1f3ff0"; g.fillRect(84, 166, 318, 5);
  g.fillStyle = "#101a17"; g.font = `500 25px ${MONO}`;
  ["IF(", "  customer_id__rel.tier = \"gold\",", "  customer_id__rel", "    .assigned_rep_id__rel.name,", "  \"queue\"", ")"].forEach((s, i) => g.fillText(s, 84, 250 + i * 46));
  g.strokeStyle = "#1f3ff0"; g.lineWidth = 5; g.beginPath(); g.moveTo(130, 560); g.lineTo(130, 640); g.moveTo(112, 618); g.lineTo(130, 642); g.lineTo(148, 618); g.stroke();
  g.fillStyle = "#3c4a46";
  ["SELECT CASE WHEN c.tier = 'gold'", "  THEN r.name ELSE 'queue' END", "FROM rental_contract t", "LEFT JOIN customer c", "  ON c.id = t.customer_id", "LEFT JOIN rep r", "  ON r.id = c.assigned_rep_id"].forEach((s, i) => g.fillText(s, 84, 720 + i * 46));
});
const address = () => canvas(700, 340, (g, w, h) => {
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#101a17"; g.font = "300 74px Georgia, serif"; g.fillText("Shmuel Kamensky", 46, 150);
  g.font = `500 40px ${MONO}`; g.fillStyle = "#1f3ff0"; g.fillText("shmuel.tech", 48, 240);
});
const lit = t => new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
const ink = t => new THREE.MeshBasicMaterial({ map: t, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const DRAWN = { spawnkit_screen: () => lit(terminal()), kvm_screen: () => lit(phone()), formql_text: () => ink(formula()), contact_text: () => ink(address()) };

// ---------------------------------------------------------------- reflections: a small picture of the room
async function reflections() {
  const img = new Image(); img.src = "/env.webp?2"; await img.decode();
  const c = new OffscreenCanvas(img.width, img.height), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const src = g.getImageData(0, 0, c.width, c.height).data, out = new Uint16Array(src.length), one = THREE.DataUtils.toHalfFloat(1);
  const lut = Uint16Array.from({ length: 256 }, (_, v) => THREE.DataUtils.toHalfFloat((v / 255) ** 3 * 16));   // stored as cube root of light / 16
  for (let i = 0; i < src.length; i += 4) { out[i] = lut[src[i]]; out[i + 1] = lut[src[i + 1]]; out[i + 2] = lut[src[i + 2]]; out[i + 3] = one; }
  const t = new THREE.DataTexture(out, c.width, c.height, THREE.RGBAFormat, THREE.HalfFloatType);
  Object.assign(t, { mapping: THREE.EquirectangularReflectionMapping, colorSpace: THREE.LinearSRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, flipY: true, needsUpdate: true });
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromEquirectangular(t).texture; p.dispose(); t.dispose();
}

// ---------------------------------------------------------------- the model
const gltf = new GLTFLoader(), parse = buf => new Promise((ok, no) => gltf.parse(buf, "", ok, no));
const pick = [], boxes = {};
const [model] = await Promise.all([boot.glb.then(parse), reflections().catch(() => {})]).catch(() => [null]);
if (!model) { boot.plain(); throw new Error("desk skipped"); }
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const slots = {};   // picture name -> every [material, property] that shows it, for when the sharp one arrives
model.scene.traverse(o => {
  if (!o.isMesh) return;
  const hot = o.name.split("_")[0];
  if (DRAWN[o.name]) o.material = DRAWN[o.name]();
  else if (o.name === "room") o.material = new THREE.MeshBasicMaterial({ map: o.material.emissiveMap });   // walls need no reflections
  else if (o.material.emissiveMap) { o.material.emissiveMap.anisotropy = Math.min(8, maxAniso); o.material.envMapIntensity = 0.9; }
  for (const k of ["map", "emissiveMap", "roughnessMap", "metalnessMap"]) {
    const t = o.material[k]; if (t?.name) (slots[t.name] ||= []).push([o.material, k]);
  }
  if (PAGE[hot]) { o.userData.hot = hot; pick.push(o); boxes[hot] = (boxes[hot] || new THREE.Box3()).expandByObject(o); }
});
scene.add(model.scene);

// Steam over the mug: one sheet that turns to face the camera, with noise drifting up through it.
const steam = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.3).translate(0, 0.15, 0), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: { value: 0 } },
  vertexShader: "varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `varying vec2 v; uniform float t;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { return .5 * n(p) + .25 * n(p * 2.03) + .125 * n(p * 4.01); }
    void main() {
      float y = v.y, lean = (fbm(vec2(y * 2.2 - t * .22, t * .06)) - .44) * .55 * y;      // wisps wander more the higher they are
      float x = (v.x - .5 + lean) / (.13 + .3 * y);                                        // and spread as they rise
      float wisp = smoothstep(.28, .66, fbm(vec2(x * 1.5 + 3., y * 3.2 - t * .4))); wisp = mix(wisp, 1., (1. - y) * (1. - y) * .55);
      float a = exp(-x * x * 3.5) * wisp * smoothstep(0., .1, y) * (1. - smoothstep(.4, 1., y)) * 1.05;
      gl_FragColor = vec4(1., .985, .96, a);
    }` }));
steam.position.set(-0.58, 0.073, 0.2); steam.renderOrder = 5; scene.add(steam);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let puff = 0;
let proxy = model.scene.getObjectByName("foot_proxy");

// ---------------------------------------------------------------- views
const V = (x, y, z) => new THREE.Vector3(x, y, z), wide = () => innerWidth > 760;
function home() {
  const a = camera.aspect, tall = a < 1;
  // upright screens look down the length of the desk, so it fills the height instead of a thin band
  const target = tall ? V(0.02, 0.02, -0.02) : V(0, 0.1, -0.02), dir = (tall ? V(-0.8, 0.66, 0.5) : V(0.02, 0.42, 0.9)).normalize();
  const half = tall ? 0.56 : 0.8, d = Math.min(2.9, Math.max(1.45, half / (Math.tan(camera.fov * Math.PI / 360) * a)));
  return { pos: target.clone().addScaledVector(dir, d), target, off: [0, 0] };
}
function look(hot, detail) {
  const s = boxes[hot].getBoundingSphere(new THREE.Sphere());
  // leave the object in the part of the screen the card does not cover
  const w = wide(), fill = w ? Math.min(1, camera.aspect * (detail ? 0.5 : 0.9)) : detail ? 0.3 : 0.42;
  const d = Math.max(0.3, s.radius / (Math.sin(camera.fov * Math.PI / 360) * fill) * 1.05);
  const off = w ? (detail ? [0.24, 0] : [0, 0.14]) : [0, detail ? 0.34 : 0.24];
  return { pos: s.center.clone().addScaledVector(V(...FROM[hot]).normalize(), d), target: s.center.clone(), off };
}
let fly = null, off = [0, 0];
function go(to, ms = 1100) {
  fly = { t0: performance.now(), ms, p0: camera.position.clone(), q0: controls.target.clone(), o0: off.slice(), ...to };
  controls.enabled = false; kick();
}
function route(ms) {
  const id = location.hash.slice(1), hot = HOT[id];
  go(hot ? look(hot, id !== "writing" && id !== "contact") : home(), ms);
}

// ---------------------------------------------------------------- drawing, only when something moved
const names = Object.keys(LABEL).map(hot => {
  const a = document.createElement("a"); a.href = "#" + PAGE[hot]; a.textContent = LABEL[hot]; a.className = "tag"; tags.append(a);
  const b = hot === "kvm" ? new THREE.Box3().setFromObject(model.scene.getObjectByName("kvm_screen")) : boxes[hot], c = b.getCenter(V());
  return { a, at: V(c.x, b.max.y + 0.014, c.z), hot };
});
const tmp = V();
let raf = 0, W = 0, H = 0;
const kick = () => { raf ||= requestAnimationFrame(frame); };
function frame(now) {
  raf = 0;
  if (fly) {
    const k = Math.min(1, (now - fly.t0) / fly.ms), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    camera.position.lerpVectors(fly.p0, fly.pos, e); controls.target.lerpVectors(fly.q0, fly.target, e);
    off = [0, 1].map(i => fly.o0[i] + (fly.off[i] - fly.o0[i]) * e);
    camera.setViewOffset(W, H, off[0] * W, off[1] * H, W, H); camera.lookAt(controls.target);
    if (k === 1) { fly = null; controls.enabled = true; } kick();
  } else {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -0.72, 0.72);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0, 0.35);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -0.34, 0.36);
    if (controls.update()) kick();
    const p = camera.position;                             // stay inside the room
    p.x = THREE.MathUtils.clamp(p.x, -1.38, 2.45); p.y = THREE.MathUtils.clamp(p.y, 0.05, 1.8); p.z = Math.min(p.z, 3.05);
  }
  // the steam is the only thing that moves by itself: redraw for it about 30 times a second, and only while the mug is in view
  steam.rotation.y = Math.atan2(camera.position.x - steam.position.x, camera.position.z - steam.position.z);
  steam.material.uniforms.t.value = still ? 0 : now / 1000;
  tmp.set(-0.58, 0.2, 0.2).project(camera); clearTimeout(puff);
  if (!still && !document.hidden && tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.3) puff = setTimeout(kick, 30);
  renderer.render(scene, camera);
  for (const n of names) {
    tmp.copy(n.at).project(camera);
    n.a.style.transform = `translate(${((tmp.x + 1) / 2 * W).toFixed(1)}px, ${((1 - tmp.y) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
    n.a.style.visibility = tmp.z < 1 ? "" : "hidden";
  }
  bench && bench(now);
}
function size() {
  W = stage.clientWidth; H = stage.clientHeight;
  renderer.setSize(W, H); camera.aspect = W / H; camera.fov = W < H ? 44 : 32; camera.setViewOffset(W, H, off[0] * W, off[1] * H, W, H);
  camera.updateProjectionMatrix();
}
controls.addEventListener("change", kick);
document.addEventListener("visibilitychange", kick);
controls.addEventListener("start", () => root.classList.add("moved"));

// ---------------------------------------------------------------- pointing at things
const ray = new THREE.Raycaster(), at = new THREE.Vector2();
const under = e => {
  at.set(e.offsetX / W * 2 - 1, 1 - e.offsetY / H * 2); ray.setFromCamera(at, camera);
  return ray.intersectObjects(pick, false)[0]?.object.userData.hot;
};
let down = null, hover;
const el = renderer.domElement;
el.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY, e.timeStamp]; });
el.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || e.timeStamp - down[2] > 500) return;
  const hot = under(e); if (hot) location.hash = PAGE[hot]; else if (location.hash.length > 1) location.hash = "";
});
el.addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse" || e.buttons) return;
  const hot = under(e); if (hot === hover) return;
  hover = hot; el.style.cursor = hot ? "pointer" : "grab";
  for (const n of names) n.a.classList.toggle("hot", n.hot === hot);
});

// ---------------------------------------------------------------- an honest speed reading: add ?bench to the address
let bench = null;
if (new URLSearchParams(location.search).has("bench")) {
  const out = Object.assign(document.createElement("p"), { className: "bench" }); document.body.append(out);
  let n = 0, t0 = 0;
  bench = now => {
    controls.autoRotate = true; controls.autoRotateSpeed = 6; kick();
    if (!t0) t0 = now;
    if (++n % 60 === 0) { const i = renderer.info.render; out.textContent = `${(60000 / (now - t0)).toFixed(0)} frames a second, ${i.calls} draw calls, ${i.triangles.toLocaleString()} triangles, ${renderer.domElement.width}×${renderer.domElement.height} px`; t0 = now; }
  };
}

// ---------------------------------------------------------------- show it
stage.append(el); size();
Object.assign(camera.position, home().pos); controls.target.copy(home().target); camera.lookAt(controls.target);
if (HOT[location.hash.slice(1)]) route(1); else { controls.update(); }
renderer.compile(scene, camera);
renderer.render(scene, camera); frame(performance.now());
requestAnimationFrame(() => root.classList.add("ready"));     // the canvas sharpens out of the blurred still
addEventListener("resize", () => { size(); if (!root.classList.contains("moved") || fly) route(1); kick(); });
addEventListener("hashchange", () => route());

// ---------------------------------------------------------------- then the sharp pictures, the most visible first
// One at a time, so each arrives as soon as it can instead of all of them sharing the line and landing together.
// A picture that fails leaves the soft one in place.
async function sharpen(name) {
  if (!slots[name]) return;
  const r = await fetch(`/desk/${name}${boot.small ? "-s" : ""}.webp?3`); if (!r.ok) return;
  const img = await createImageBitmap(await r.blob(), { premultiplyAlpha: "none" });   // decoded off the main thread
  const old = slots[name][0][0][slots[name][0][1]], t = new THREE.Texture(img);
  for (const k of ["flipY", "colorSpace", "channel", "wrapS", "wrapT", "magFilter", "minFilter", "anisotropy"]) t[k] = old[k];
  t.needsUpdate = true; renderer.initTexture(t);
  for (const [m, k] of slots[name]) m[k] = t;
  old.dispose(); old.source.data?.close?.(); kick();
}
// ---------------------------------------------------------------- then the carving at full detail
const carving = () => boot.pull(boot.small ? "/foot-s.glb?3" : "/foot.glb?3", boot.small ? 1361688 : 7090204, 90).then(parse).then(full => {
  const foot = full.scene.getObjectByName("foot"); if (!foot) return;
  const m = foot.material; m.envMapIntensity = 0.9; m.emissiveMap.anisotropy = Math.min(8, maxAniso);
  Object.assign(m, { transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -1 });
  scene.add(full.scene); renderer.compile(scene, camera);
  const t0 = performance.now();
  (function fade(now) {
    const k = Math.min(1, (now - t0) / 700); m.opacity = k; kick();
    if (k < 1) return requestAnimationFrame(fade);
    Object.assign(m, { transparent: false, polygonOffset: false, needsUpdate: true });
    if (proxy) { proxy.visible = false; proxy.material.emissiveMap?.dispose(); }   // kept, unseen, as the light thing to point at
    kick();
  })(t0);
}).catch(() => {});

(async () => {
  for (const name of ["desk_light", "room_light", "props_light", "foot_light_small", "desk_rough", "props_rough", "room_rough"])
    await sharpen(name).catch(() => {});
  carving();
})();
