// The carved foot on a home coding desk, in its chosen wood (dark walnut, oiled) and light (sun through the
// window, a warm desk lamp). Rendering is physically based: the room is lit by the sun (shadowed by the window
// frame), the window glass as an area light, the lamp, and light bounced off the room itself (captured twice,
// so walls light each other); ground-truth ambient occlusion (GTAO) darkens creases and contact.
//
// Speed: the room's textures are painted in a worker, the foot arrives after the room is on screen, shadows are
// drawn once (nothing moves), frames are drawn only when the view changes, and a slow device drops quality.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { buildRoom, ROOM } from "./room.js";

const MEAN_LUM = "0.167"; // linear luminance of the baked albedo's average colour, sRGB (167, 95, 52)
const WOOD = { tint: "#37281d", recolour: 0.95, grain: 1.28, rich: 0.78, shine: 0.3 };
const SUN = { colour: "#fff1e0", intensity: 2.8, az: 70, el: 31, distance: 3.5 };
const VIEWS = { three: [35, 25, 1], toes: [0, 8, 1], side: [90, 10, 1], bowl: [160, 60, 1], heel: [180, 15, 1], room: [28, 24, 5.2] };
const AZ = [-50, 200].map(THREE.MathUtils.degToRad);  // keep the laptop behind or beside the foot, never in front

let opts = {};
try { opts = JSON.parse(decodeURIComponent(location.hash.slice(1)) || "{}"); } catch { /* a plain link */ }
const phone = matchMedia("(pointer: coarse)").matches || (navigator.deviceMemory ?? 8) <= 4;

// Renderer: tone mapping keeps the wood's hue (AgX washed browns out); shadows are drawn on demand.
const stage = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ powerPreference: "high-performance" });
let pixelRatio = Math.min(devicePixelRatio, phone ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#1a1714");
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 12);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, minDistance: 0.12, maxDistance: 2.6, autoRotate: !opts.view, autoRotateSpeed: 0.5,
  maxPolarAngle: THREE.MathUtils.degToRad(88), minAzimuthAngle: AZ[0], maxAzimuthAngle: AZ[1] });
controls.target.set(0, 0.03, 0);

// The sun, through the window in the right-hand wall.
const sun = new THREE.DirectionalLight(SUN.colour, SUN.intensity);
const az = THREE.MathUtils.degToRad(SUN.az), el = THREE.MathUtils.degToRad(SUN.el);
sun.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(SUN.distance);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(phone ? 2048 : 4096);
Object.assign(sun.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 7 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.002;
sun.shadow.radius = 4;
scene.add(sun, sun.target);

// Post-processing: multisampled HDR render, ambient occlusion, then tone mapping and sRGB output.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: phone ? 2 : 4 }));
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
gtao.updateGtaoMaterial({ radius: 0.07, distanceExponent: 1.4, thickness: 1, distanceFallOff: 1, scale: 1, samples: 16 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
gtao.blendIntensity = 0.9;
composer.addPass(gtao);
composer.addPass(new OutputPass());

let dirty = true;
const invalidate = () => { dirty = true; };
controls.addEventListener("change", invalidate);

// Environment light: a stand-in studio first, then the room itself, captured from just above the foot.
const pmrem = new THREE.PMREMGenerator(renderer);
let envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envTarget.texture;
scene.environmentIntensity = 0.5;
let foot = null, room = null;
function captureRoom() {
  if (foot) foot.visible = false;
  room.position.y -= 0.18;  // fromScene captures at the origin; lift the eye 18 cm above the desk
  renderer.shadowMap.needsUpdate = true;
  for (let bounce = 0; bounce < 2; bounce++) {  // the second pass sees walls lit by the first: two bounces
    const next = pmrem.fromScene(scene, 0, 0.02, 10);
    envTarget.dispose();
    envTarget = next;
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 1;
  }
  room.position.y += 0.18;
  if (foot) foot.visible = true;
  renderer.shadowMap.needsUpdate = true;
  invalidate();
}
let recapture = 0;
setTimeout(() => {  // the room is built just after the first frame, so the page answers at once
  room = buildRoom(renderer.capabilities.getMaxAnisotropy(), () => {
    clearTimeout(recapture);
    recapture = setTimeout(captureRoom, 250);  // textures change what the room bounces
    invalidate();
  });
  scene.add(room);
  captureRoom();
}, 0);

// The wood: physical, the asset's maps, the baked albedo recoloured to dark walnut keeping its measured grain.
function makeWood(src) {
  const m = new THREE.MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale,
    roughnessMap: src.roughnessMap, metalness: 0, side: THREE.DoubleSide, roughness: 1 - 0.55 * WOOD.shine,
    clearcoat: 0.7 * WOOD.shine, clearcoatRoughness: 0.5 - 0.42 * WOOD.shine });
  const tint = new THREE.Color(WOOD.tint);
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
{
  vec3 c = diffuseColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 t = vec3(${tint.r}, ${tint.g}, ${tint.b}) * pow(max(l, 1e-4) / ${MEAN_LUM}, ${WOOD.grain.toFixed(3)});
  vec3 o = mix(c, t, ${WOOD.recolour.toFixed(3)});
  float lo = dot(o, vec3(0.2126, 0.7152, 0.0722));
  diffuseColor.rgb = max(mix(vec3(lo), o, ${WOOD.rich.toFixed(3)}), 0.0);
}`);
  };
  return m;
}

const load = document.getElementById("load"), bar = load.querySelector("i");
new GLTFLoader().load(phone ? "foot-2k.glb" : "foot.glb", (g) => {
  foot = g.scene;
  foot.traverse((o) => {
    if (o.isMesh) {
      o.material = makeWood(o.material);
      o.castShadow = o.receiveShadow = true;
    }
  });
  const box = new THREE.Box3().setFromObject(foot), c = box.getCenter(new THREE.Vector3());
  foot.position.set(-c.x, -box.min.y, -c.z);
  scene.add(foot);
  controls.target.set(0, (box.max.y - box.min.y) / 2, 0);
  placeCamera();
  renderer.shadowMap.needsUpdate = true;
  invalidate();
  load.remove();
}, (e) => { if (e.total) bar.style.width = `${(100 * e.loaded) / e.total}%`; },
() => { load.firstChild.textContent = "Could not load the foot"; });

// Camera: named views, eased; never through the walls.
const fitDist = () => 0.36 * Math.max(1, 1.2 / camera.aspect);
const offset = (name) => {
  const [a, e, k] = VIEWS[name], A = THREE.MathUtils.degToRad(a), E = THREE.MathUtils.degToRad(e);
  return new THREE.Vector3(Math.sin(A) * Math.cos(E), Math.sin(E), Math.cos(A) * Math.cos(E)).multiplyScalar(k * fitDist());
};
let fly = null;
function view(name) {
  fly = { from: camera.position.clone().sub(controls.target), to: offset(name), t0: performance.now() };
}
function placeCamera() {
  camera.position.copy(controls.target).add(offset(VIEWS[opts.view] ? opts.view : "three"));
  invalidate();
}
const lo = ROOM.min.clone().addScalar(0.12), hi = ROOM.max.clone().subScalar(0.12);
function keepInside() {
  const t0 = controls.target, o = camera.position.clone().sub(t0);
  let t = 1;
  for (const ax of ["x", "y", "z"]) {
    if (t0[ax] + o[ax] > hi[ax]) t = Math.min(t, (hi[ax] - t0[ax]) / o[ax]);
    if (t0[ax] + o[ax] < lo[ax]) t = Math.min(t, (lo[ax] - t0[ax]) / o[ax]);
  }
  if (t < 1) camera.position.copy(t0).addScaledVector(o, t);
}
placeCamera();

// Quality steps for slow devices: ambient occlusion goes first, then resolution.
const fixedQuality = Boolean(opts.fixed);
let slowFrames = 0, lastFrame = 0;
function judge(now) {
  const dt = now - lastFrame;
  lastFrame = now;
  if (fixedQuality || dt > 250) return;  // a gap means the view rested, not a slow frame
  slowFrames = dt > 40 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
  if (slowFrames < 30) return;
  slowFrames = 0;
  if (gtao.enabled) gtao.enabled = false;
  else if (pixelRatio > 1) { pixelRatio = 1; renderer.setPixelRatio(1); resize(); }
}

renderer.setAnimationLoop((now) => {
  if (fly) {
    const u = Math.min((now - fly.t0) / 900, 1), s = u * u * (3 - 2 * u);
    const a = new THREE.Spherical().setFromVector3(fly.from), b = new THREE.Spherical().setFromVector3(fly.to);
    const dth = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
    const sp = new THREE.Spherical(a.radius + (b.radius - a.radius) * s, a.phi + (b.phi - a.phi) * s, a.theta + dth * s);
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sp));
    if (u >= 1) fly = null;
    dirty = true;
  }
  if (controls.autoRotate) {  // the spin sweeps back and forth between the azimuth limits
    let a = controls.getAzimuthalAngle();
    if (a < AZ[0] - 0.3) a += 2 * Math.PI;
    if (a < AZ[0] + 0.05) controls.autoRotateSpeed = -Math.abs(controls.autoRotateSpeed);
    if (a > AZ[1] - 0.05) controls.autoRotateSpeed = Math.abs(controls.autoRotateSpeed);
  }
  controls.update();
  if (!dirty) return;
  keepInside();
  dirty = false;
  composer.render();
  judge(now);
});

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(innerWidth, innerHeight);
  invalidate();
}
addEventListener("resize", resize);
resize();

// Controls on the page.
const spin = document.getElementById("spin");
const setSpin = (on) => { controls.autoRotate = on; spin.classList.toggle("on", on); };
setSpin(controls.autoRotate);
spin.onclick = () => setSpin(!controls.autoRotate);
controls.addEventListener("start", () => setSpin(false));
document.querySelectorAll("[data-view]").forEach((b) => { b.onclick = () => { setSpin(false); view(b.dataset.view); }; });
document.getElementById("shot").onclick = () => {
  composer.render();
  const a = Object.assign(document.createElement("a"), { href: renderer.domElement.toDataURL("image/jpeg", 0.92), download: "carved-foot.jpg" });
  a.click();
};
