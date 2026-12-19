import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import windmillHeritageGlb from './assets/windmill_heritage.glb';
import { Bucket, M, mul } from './utils.js';
import {
  makeAshlarTextures, makeTrimTextures, makeSlateTextures, makeWoodTextures,
  makeFloorTexture, makePlazaTexture, makeGrassTexture, makeVaultTexture, makeStainedGlassSet,
  makeFoliageTexture, makeHillsTexture,
} from './textures.js';
import { makeAshlarV4, makeTrimV4, makeSlateV4, makeStainedGlassSetV4 } from './textures_v4.js';
import { buildCathedral, DIM } from './cathedral.js';
import { buildTown } from './town.js';
import { buildDistrict } from './district.js';
import { buildWeather } from './weather.js';
import { buildMovie } from './movie.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const IS_WEBDRIVER = !!navigator.webdriver;

/* ================================================================== */
/*  Renderer & scene                                                   */
/* ================================================================== */

const canvas = $('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(window.devicePixelRatio || 1, 2);
if (IS_WEBDRIVER) dpr = 1;
renderer.setPixelRatio(dpr);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

// renderer string for perf decisions
let glRenderer = '';
try {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  glRenderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
} catch (e) { /* ignore */ }
const LOW_POWER = /swiftshader|llvmpipe|software/i.test(glRenderer);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe4c9a6, 180, 660);
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.15, 2200);
camera.position.set(84, 50, 116);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.7;
controls.minDistance = 2.2;
controls.maxDistance = 340;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 35, 2);
controls.autoRotate = false;
controls.autoRotateSpeed = 0.35;

/* ================================================================== */
/*  Procedural textures & materials                                    */
/* ================================================================== */

const aniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
const texAshlar = makeAshlarV4(aniso);
const texTrim = makeTrimV4(aniso);
const texSlate = makeSlateV4(aniso);
const texWood = makeWoodTextures(aniso);
const texFloor = makeFloorTexture(aniso);
const texPlaza = makePlazaTexture(aniso);
const texGrass = makeGrassTexture(aniso);
const texVault = makeVaultTexture(aniso);
const texGlass = makeStainedGlassSetV4(aniso);

const plazaMap = texPlaza.clone(); plazaMap.needsUpdate = true; plazaMap.repeat.set(30, 30);
const grassMap = texGrass.clone(); grassMap.needsUpdate = true; grassMap.repeat.set(1, 1);

const std = (o) => new THREE.MeshStandardMaterial(o);

const M_ashlar = std({
  map: texAshlar.map, normalMap: texAshlar.normalMap, normalScale: new THREE.Vector2(1.05, 1.05),
  roughnessMap: texAshlar.roughnessMap, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.26, color: 0xf8f3e9,
});
const M_trim = std({
  map: texTrim.map, normalMap: texTrim.normalMap, normalScale: new THREE.Vector2(0.8, 0.8),
  roughnessMap: texTrim.roughnessMap, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.30, color: 0xf5f0e5,
});
const M_dark = std({ color: 0x211c17, roughness: 0.97, metalness: 0.0, envMapIntensity: 0.08 });
const M_roof = std({
  map: texSlate.map, normalMap: texSlate.normalMap, normalScale: new THREE.Vector2(1.1, 1.1),
  roughnessMap: texSlate.roughnessMap, roughness: 0.7, metalness: 0.28, envMapIntensity: 0.85, color: 0xdde3ea,
});
const M_copper = std({ color: 0x5f8579, roughness: 0.5, metalness: 0.68, envMapIntensity: 0.95 });
const M_gold = std({ color: 0xcf9f42, roughness: 0.3, metalness: 1.0, envMapIntensity: 1.25 });
const M_iron = std({ color: 0x161517, roughness: 0.52, metalness: 0.8, envMapIntensity: 0.7 });
const M_wood = std({ map: texWood.map, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.2, color: 0xefe2d2 });
const M_floor = std({ map: texFloor, roughness: 0.36, metalness: 0.04, envMapIntensity: 0.5, color: 0xf1ece4 });
const M_paving = std({ map: texPlaza, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.16, color: 0xe0d9cd });
const M_vault = std({ map: texVault, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.2, side: THREE.DoubleSide, color: 0xf0f4ff });
const M_carpet = std({ color: 0x6d1523, roughness: 0.97, metalness: 0.0, envMapIntensity: 0.08 });
const M_cloth = std({ color: 0xf3ead8, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.1 });
const M_flame = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.45), toneMapped: false, fog: false });

const glassMats = {};
for (const [name, tex] of Object.entries({
  glassA: texGlass.lancetA, glassB: texGlass.lancetB, glassC: texGlass.lancetC,
  roseMain: texGlass.roseMain, roseSmall: texGlass.roseSmall,
})) {
  glassMats[name] = new THREE.MeshBasicMaterial({
    map: tex, color: new THREE.Color(0.96, 0.96, 0.96), side: THREE.DoubleSide, toneMapped: false, fog: false,
  });
}

const materials = {
  ashlar: M_ashlar, trim: M_trim, dark: M_dark, roof: M_roof, copper: M_copper, gold: M_gold,
  iron: M_iron, wood: M_wood, floor: M_floor, paving: M_paving, vault: M_vault, carpet: M_carpet,
  cloth: M_cloth, flame: M_flame, ...glassMats,
};
{
  const MAT_NAMES = {
    ashlar: 'Stone_Ashlar', trim: 'Carved_Limestone', dark: 'Shadow_Recesses', roof: 'Slate_Lead_Roofs',
    copper: 'Aged_Copper_Ornaments', gold: 'Gilded_Details', iron: 'Wrought_Iron', wood: 'Oak_Woodwork',
    floor: 'Polished_Checker_Floor', paving: 'Podium_Paving', vault: 'Painted_Vaults', carpet: 'Carpet',
    cloth: 'Linen_Cloth', flame: 'Candle_Flames', glassA: 'Stained_Glass_A', glassB: 'Stained_Glass_B',
    glassC: 'Stained_Glass_C', roseMain: 'Rose_Window_Glass', roseSmall: 'Rose_Window_Glass_Variant',
  };
  for (const k of Object.keys(materials)) if (MAT_NAMES[k]) materials[k].name = MAT_NAMES[k];
}

/* ================================================================== */
/*  Buckets & cathedral assembly                                       */
/* ================================================================== */

const bucketDefs = {
  ashlar: { uv: 0.25 },
  trim: { uv: 0.55 },
  dark: { uv: 0.25 },
  roof: { uv: 0.34 },
  copper: { uv: 0.5 },
  gold: { project: false },
  iron: { project: false },
  wood: { uv: 0.5 },
  floor: { uv: 0.25, cast: false },
  paving: { uv: 0.25, cast: false },
  vault: { uv: 0.29, cast: false },
  carpet: { uv: 0.5, cast: false },
  cloth: { project: false, cast: false },
  flame: { project: false, cast: false, receive: false },
  glassA: { project: false, cast: false, receive: false },
  glassB: { project: false, cast: false, receive: false },
  glassC: { project: false, cast: false, receive: false },
  roseMain: { project: false, cast: false, receive: false },
  roseSmall: { project: false, cast: false, receive: false },
};

const buckets = {};
for (const [name, def] of Object.entries(bucketDefs)) {
  buckets[name] = new Bucket(name, {
    project: def.project !== false, uvScale: def.uv ?? 0.25,
    castShadow: def.cast !== false, receiveShadow: def.receive !== false,
  });
}

let partsCount = 0;
const ctx = {
  buckets,
  add(bucketName, geo, matrix) {
    const b = buckets[bucketName];
    if (!b) throw new Error('Unknown bucket: ' + bucketName);
    b.add(geo, matrix || null);
    partsCount++;
  },
};

const tBuild0 = performance.now();
buildCathedral(ctx);
const buildMs = performance.now() - tBuild0;

const cathedralGroup = new THREE.Group();
cathedralGroup.name = 'Cathedrale_Sainte_Aurelie';
const glassMeshes = [];
const buildingMeshes = [];
const meshNames = {
  ashlar: 'Stone_Ashlar', trim: 'Carved_Limestone', dark: 'Shadow_Recesses', roof: 'Slate_Lead_Roofs',
  copper: 'Aged_Copper_Ornaments', gold: 'Gilded_Details', iron: 'Wrought_Iron', wood: 'Oak_Woodwork',
  floor: 'Polished_Checker_Floor', paving: 'Podium_Paving', vault: 'Painted_Vaults', carpet: 'Carpet',
  cloth: 'Linen_Cloth', flame: 'Candle_Flames', glassA: 'Stained_Glass_A', glassB: 'Stained_Glass_B',
  glassC: 'Stained_Glass_C', roseMain: 'Rose_Window_Glass', roseSmall: 'Rose_Window_Glass_Variant',
};
for (const name of Object.keys(bucketDefs)) {
  const mesh = buckets[name].build(materials[name]);
  mesh.name = meshNames[name] || name;
  mesh.userData.mat = materials[name];
  cathedralGroup.add(mesh);
  buildingMeshes.push(mesh);
  if (name.startsWith('glass') || name.startsWith('rose')) glassMeshes.push(mesh);
}
scene.add(cathedralGroup);

// stats
let triCount = 0, vertCount = 0;
for (const mesh of buildingMeshes) {
  const g = mesh.geometry;
  vertCount += g.attributes.position.count;
  triCount += (g.index ? g.index.count : g.attributes.position.count) / 3;
}
const bbox = new THREE.Box3().setFromObject(cathedralGroup);
const modelSize = bbox.getSize(new THREE.Vector3());
const stats = {
  triangles: Math.round(triCount),
  vertices: Math.round(vertCount),
  parts: partsCount,
  height: modelSize.y,
  width: modelSize.x,
  length: modelSize.z,
  buildMs,
  buckets: buildingMeshes.length,
  lowPower: LOW_POWER,
};

/* ================================================================== */
/*  Sky, stars, lighting                                               */
/* ================================================================== */

const skyUniforms = {
  cTop: { value: new THREE.Color(0x245a9c) },
  cHorizon: { value: new THREE.Color(0xe8c193) },
  cBottom: { value: new THREE.Color(0x8f8878) },
  sunColor: { value: new THREE.Color(0xffd7a0) },
  sunDir: { value: new THREE.Vector3(-0.5, 0.55, 0.6).normalize() },
  sunGlow: { value: 22.0 },
  sunSize: { value: 0.0006 },
  sunPower: { value: 0.55 },
  cloudAmt: { value: 1.0 },
  cloudCol: { value: new THREE.Color(0xfff4e2) },
  cloudShade: { value: new THREE.Color(0x8e97a8) },
  uTime: { value: 0.0 },
  uFlash: { value: 0.0 },
  uStorm: { value: 0.0 },
};
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: /* glsl */`
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    varying vec3 vDir;
    uniform vec3 cTop, cHorizon, cBottom, sunColor, sunDir, cloudCol, cloudShade;
    uniform float sunGlow, sunSize, sunPower, cloudAmt, uTime, uFlash, uStorm;
    float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i), b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.07 + vec2(17.3, 9.1); a *= 0.5; }
      return v;
    }
    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, 0.0, 1.0);
      vec3 col = mix(cHorizon, cTop, pow(h, 0.40));
      col = mix(col, cBottom, smoothstep(0.02, -0.09, d.y));
      vec3 sdir = normalize(sunDir);
      float sd = max(dot(d, sdir), 0.0);
      float glow = pow(sd, sunGlow) * sunPower;
      float disc = smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.35, sd) * 2.4;
      if (cloudAmt > 0.002 && d.y > 0.012) {
        // two cloud decks projected onto flat layers
        vec2 uv = d.xz / (d.y + 0.14);
        float n1 = fbm(uv * 0.55 + vec2(uTime * 0.003, 0.0));
        float n2 = fbm(uv * 1.55 + vec2(4.2 - uTime * 0.004, 7.7));
        float th0 = mix(0.56, 0.27, uStorm);
        float th1 = mix(0.86, 0.66, uStorm);
        float dens = smoothstep(th0, th1, n1 * 0.70 + n2 * 0.36 + uStorm * 0.13);
        float fade = smoothstep(0.012, 0.15, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y) * 0.35);
        // fake lighting: top lit by sun, body shaded
        float sunLit = (0.74 + 0.30 * pow(sd, 3.0)) * (1.0 - 0.42 * uStorm);
        vec3 body = mix(cloudCol, cloudShade, smoothstep(0.47, 0.88, n2) * 0.58);
        body *= sunLit;
        body += sunColor * glow * 1.6 * (1.0 - dens * 0.4);
        body += vec3(0.60, 0.70, 0.98) * uFlash * (0.20 + dens * 1.9) * fade;
        col = mix(col, body, clamp(dens * cloudAmt, 0.0, 1.0) * fade);
        glow *= 1.0 - dens * cloudAmt * fade * 0.55;
        disc *= 1.0 - dens * cloudAmt * fade;
      }
      col += vec3(0.36, 0.46, 0.72) * uFlash * (0.22 + 0.55 * exp(-abs(d.y) * 2.2));
      col += sunColor * glow + sunColor * disc;
      // horizon haze band
      col += cHorizon * 0.10 * exp(-abs(d.y) * 11.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMat);
skyMesh.frustumCulled = false;
skyMesh.renderOrder = -10;
scene.add(skyMesh);

// stars
const starGeo = new THREE.BufferGeometry();
{
  const N = 1400, arr = new Float32Array(N * 3);
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < N; i++) {
    const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2;
    const y = Math.abs(u) * 0.95 + 0.04, rr = Math.sqrt(1 - y * y);
    arr[i * 3] = Math.cos(th) * rr * 940;
    arr[i * 3 + 1] = y * 940;
    arr[i * 3 + 2] = Math.sin(th) * rr * 940;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
}
const starMat = new THREE.PointsMaterial({
  color: 0xdfe8ff, size: 1.9, sizeAttenuation: false, transparent: true, opacity: 0,
  depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
});
const stars = new THREE.Points(starGeo, starMat);
stars.frustumCulled = false;
stars.renderOrder = -9;
scene.add(stars);

// environment reflections
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.36;

const hemi = new THREE.HemisphereLight(0xa9c8f2, 0x6d6455, 0.46);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe0b4, 4.4);
sun.castShadow = true;
sun.shadow.radius = 2.6;
sun.shadow.mapSize.set(LOW_POWER ? 2048 : 4096, LOW_POWER ? 2048 : 4096);
sun.shadow.camera.left = -320;
sun.shadow.camera.right = 190;
sun.shadow.camera.top = 180;
sun.shadow.camera.bottom = -220;
sun.shadow.camera.near = 40;
sun.shadow.camera.far = 760;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 2.6;
sun.target.position.set(0, 22, -2);
scene.add(sun);
scene.add(sun.target);

// facade & interior lights
function makeSpot(x, y, z, tx, ty, tz, color, angle = 0.55, penumbra = 0.9, intensity = 1) {
  const sp = new THREE.SpotLight(color, 0, 190, angle, penumbra, 1.35);
  sp.position.set(x, y, z);
  sp.target.position.set(tx, ty, tz);
  scene.add(sp); scene.add(sp.target);
  sp.userData.maxIntensity = intensity;
  return sp;
}
const spots = [
  makeSpot(-17, 1.5, 64, -11, 36, 40.5, 0xffc884, 0.42, 0.95, 260),
  makeSpot(17, 1.5, 64, 11, 36, 40.5, 0xffc884, 0.42, 0.95, 260),
  makeSpot(-8.5, 1.2, 58, 0, 24, 40.2, 0xffd090, 0.48, 1.0, 210),
  makeSpot(8.5, 1.2, 58, 0, 24, 40.2, 0xffd090, 0.48, 1.0, 210),
  makeSpot(-66, 2.0, 28, -6, 26, 8, 0xffc47c, 0.50, 1.0, 130),
  makeSpot(66, 2.0, 28, 6, 26, 8, 0xffc47c, 0.50, 1.0, 130),
];

const interiorLights = [];
for (const lp of ctx.lightPoints) {
  const pl = new THREE.PointLight(0xffc47a, 0, 40, 1.75);
  pl.position.set(lp.x, lp.y, lp.z);
  scene.add(pl);
  interiorLights.push(pl);
}
const altarFill = new THREE.PointLight(0xffb968, 0, 34, 1.7);
altarFill.position.set(0, 7.5, -28.5);
scene.add(altarFill);

/* ================================================================== */
/*  Environment props: plaza, grass, trees, lamps                      */
/* ================================================================== */

const envGroup = new THREE.Group();
envGroup.name = 'Environment';
scene.add(envGroup);

// meadow ground with a rectangular cut-out for the river channel
const grassShape = new THREE.Shape();
grassShape.moveTo(-1600, -1600); grassShape.lineTo(1600, -1600); grassShape.lineTo(1600, 1600); grassShape.lineTo(-1600, 1600); grassShape.closePath();
const riverCut = new THREE.Path();
riverCut.moveTo(-286, -163); riverCut.lineTo(286, -163); riverCut.lineTo(286, -131); riverCut.lineTo(-286, -131); riverCut.closePath();
grassShape.holes.push(riverCut);
const grassGeo = new THREE.ShapeGeometry(grassShape);
{
  const uv = grassGeo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 23.08, uv.getY(i) / 23.08);
  uv.needsUpdate = true;
}
const grassMat = std({ map: grassMap, roughness: 1.0, metalness: 0, color: 0xd4d6c4, envMapIntensity: 0.03 });
const grass = new THREE.Mesh(grassGeo, grassMat);
grass.rotation.x = -Math.PI / 2;
grass.position.y = -0.36;
grass.receiveShadow = false;
envGroup.add(grass);


/* ---- soft ground-contact occlusion around the building footprint ---- */
{
  const cw = 512, ch = 640;
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const x = cv.getContext('2d');
  const PX = (wx) => (wx + 50) / 100 * cw;
  const PZ = (wz) => (wz + 62) / 124 * ch;
  x.filter = 'blur(26px)';
  x.fillStyle = 'rgba(22,18,13,0.62)';
  x.fillRect(PX(-12.5), PZ(-46), PX(12.5) - PX(-12.5), PZ(42.5) - PZ(-46));
  x.fillRect(PX(-27.5), PZ(-15.5), PX(27.5) - PX(-27.5), PZ(-4.6) - PZ(-15.5));
  x.fillRect(PX(-18.5), PZ(31.5), PX(18.5) - PX(-18.5), PZ(41.8) - PZ(31.5));
  x.beginPath(); x.ellipse(PX(0), PZ(-37.5), (PX(12.5) - PX(0)), (PZ(-33) - PZ(-44.5)), 0, 0, Math.PI * 2); x.fill();
  x.filter = 'none';
  const aoTex = new THREE.CanvasTexture(cv);
  aoTex.colorSpace = THREE.SRGBColorSpace;
  const aoDecal = new THREE.Mesh(
    new THREE.PlaneGeometry(100, 124),
    new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false, fog: true })
  );
  aoDecal.rotation.x = -Math.PI / 2;
  aoDecal.position.set(0, -0.324, 0);
  aoDecal.renderOrder = 1;
  envGroup.add(aoDecal);
}

// low stone ring framing the plaza
{
  const ringMat = std({ map: texTrim.map, color: 0xd8ccb6, roughness: 0.85, metalness: 0.0 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(82.4, 84.0, 96), std({ color: 0xa89d8a, roughness: 0.9 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -0.3; ring.receiveShadow = true;
  envGroup.add(ring);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.2 && Math.sin(a) > 0) continue;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.75), ringMat);
    post.position.set(Math.cos(a) * 83.2, 0.1, Math.sin(a) * 83.2);
    post.rotation.y = -a;
    post.castShadow = true; post.receiveShadow = true;
    envGroup.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.42, 4), ringMat);
    cap.position.set(Math.cos(a) * 83.2, 0.73, Math.sin(a) * 83.2);
    cap.rotation.y = -a + Math.PI / 4;
    cap.castShadow = true;
    envGroup.add(cap);
  }
}

/* ---- trees (clipped cypress-like & round canopy) ---- */
const trunkMat = std({ color: 0x443528, roughness: 0.96 });
const foliageTex = makeFoliageTexture(aniso);
foliageTex.wrapS = foliageTex.wrapT = THREE.RepeatWrapping;
const leafMatA = std({ map: foliageTex, color: 0xd8dccd, roughness: 0.96, envMapIntensity: 0.05 });
const leafMatB = std({ map: foliageTex, color: 0xbcc2b1, roughness: 0.96, envMapIntensity: 0.05 });
const leafMatC = std({ map: foliageTex, color: 0x9ea694, roughness: 0.97, envMapIntensity: 0.05 });

function roughenGeo(geo, amp = 0.14, seed = 1.0) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n1 = Math.sin(x * 1.3 + seed) * Math.cos(y * 1.7 + seed * 1.3) * Math.sin(z * 1.5 + seed * 0.7);
    const n2 = Math.sin(x * 3.9 + seed * 2.1) * Math.sin(y * 4.3 + seed) * Math.sin(z * 4.7 + seed * 0.4);
    const k = 1 + n1 * amp + n2 * amp * 0.45;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeRoundTree(x, z, s = 1, matIdx = 0, seed = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * s, 0.42 * s, 3.8 * s, 7), trunkMat);
  trunk.position.y = 1.9 * s; trunk.castShadow = true; g.add(trunk);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + seed;
    const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.16 * s, 2.4 * s, 5), trunkMat);
    limb.position.set(Math.cos(a) * 0.55 * s, 4.1 * s, Math.sin(a) * 0.55 * s);
    limb.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
    g.add(limb);
  }
  const mats = [leafMatA, leafMatB, leafMatC];
  const blobs = [
    [0.0, 5.9, 0.0, 2.35], [1.55, 5.0, 0.55, 1.75], [-1.5, 5.15, -0.45, 1.8],
    [0.45, 4.6, -1.45, 1.65], [-0.5, 4.55, 1.4, 1.6], [-0.4, 7.1, 0.3, 1.6], [0.9, 6.5, -0.8, 1.45],
  ];
  blobs.forEach(([bx, by, bz, br], i) => {
    const geo = roughenGeo(new THREE.IcosahedronGeometry(br * s, 2), 0.16, seed + i * 1.7);
    const m = new THREE.Mesh(geo, mats[(matIdx + i) % 3]);
    m.position.set(bx * s, by * s, bz * s);
    m.scale.y = 0.86;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  });
  g.position.set(x, -0.34, z);
  envGroup.add(g);
  return g;
}

function makeCypress(x, z, h = 13, r = 1.5, seed = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 2.4, 6), trunkMat);
  trunk.position.y = 1.2; trunk.castShadow = true; g.add(trunk);
  const pts = [];
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const rr = Math.max(0.015, r * Math.pow(Math.sin(Math.PI * (0.03 + 0.95 * t)), 0.6) * (1 - 0.3 * t) * (1 - 0.97 * Math.pow(t, 6)));
    pts.push(new THREE.Vector2(rr, 1.6 + t * (h - 1.6)));
  }
  const body = new THREE.Mesh(roughenGeo(new THREE.LatheGeometry(pts, 12), 0.12, seed), leafMatC);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  const body2 = new THREE.Mesh(roughenGeo(new THREE.LatheGeometry(pts, 9), 0.17, seed + 2.3), leafMatA);
  body2.scale.set(0.85, 0.96, 0.85); body2.position.y = 0.4; body2.rotation.y = 0.7;
  g.add(body2);
  g.position.set(x, -0.34, z);
  envGroup.add(g);
  return g;
}

// parterre lawns + low hedges flanking the forecourt
const lawnTex = texGrass.clone(); lawnTex.needsUpdate = true; lawnTex.repeat.set(7.5, 10);
const lawnMat = std({ map: lawnTex, color: 0xd2d6b4, roughness: 1.0, envMapIntensity: 0.04 });
const hedgeTex = texGrass.clone(); hedgeTex.needsUpdate = true; hedgeTex.repeat.set(9, 0.8);
const hedgeMat = std({ map: hedgeTex, color: 0x8b9a76, roughness: 0.96, envMapIntensity: 0.05 });
const borderMat = std({ color: 0xcabca4, roughness: 0.9 });
function addParterre(cx, cz, w, d) {
  const g = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), borderMat);
  bed.position.y = 0.09; bed.receiveShadow = true; bed.castShadow = true; g.add(bed);
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(w - 1.4, 0.16, d - 1.4), lawnMat);
  lawn.position.y = 0.15; lawn.receiveShadow = true; g.add(lawn);
  // low box hedge ring
  for (const s of [-1, 1]) {
    const h1 = new THREE.Mesh(new THREE.BoxGeometry(w - 2.6, 0.62, 0.8), hedgeMat);
    h1.position.set(0, 0.42, s * (d / 2 - 1.45)); h1.castShadow = true; h1.receiveShadow = true; g.add(h1);
    const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.62, d - 3.3), hedgeMat);
    h2.position.set(s * (w / 2 - 1.65), 0.42, 0); h2.castShadow = true; h2.receiveShadow = true; g.add(h2);
  }
  // central round fountain / planter
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.7, 0.7, 20), borderMat);
  basin.position.y = 0.5; basin.castShadow = true; basin.receiveShadow = true; g.add(basin);
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.15, 24), std({ color: 0x31566b, roughness: 0.12, metalness: 0.4, envMapIntensity: 1.0 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.87; g.add(water);
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.5, 10), borderMat);
  pedestal.position.y = 1.4; pedestal.castShadow = true; g.add(pedestal);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.35, 0.32, 14), borderMat);
  bowl.position.y = 2.25; bowl.castShadow = true; g.add(bowl);
  g.position.set(cx, -0.34, cz);
  envGroup.add(g);
  return g;
}
addParterre(-42, 62, 22, 30);
addParterre(42, 62, 22, 30);

// trees — laid out around the town ring, avenue and river banks
const cypressPositions = [
  [-27, 48, 14], [27, 48, 14],
  [-60, 46, 14], [60, 46, 14],
  [-70, 25, 13], [70, 25, 13],
  [-78, -30, 14], [78, -30, 14],
  [-24, -76, 13], [24, -76, 13],
  [-46, -68, 12], [46, -68, 12],
  // near river bank
  [-32, 129.3, 13], [32, 129.3, 13], [-64, 129.3, 14], [64, 129.3, 14], [-100, 129.3, 13], [100, 129.3, 13],
  // far river bank
  [-38, 164.7, 13], [38, 164.7, 13], [-72, 164.7, 14], [72, 164.7, 14], [-108, 164.7, 13], [108, 164.7, 13],
];
cypressPositions.forEach(([x, z, h], i) => makeCypress(x, z, h, 1.45 + (h - 13) * 0.06, i * 1.9 + 0.7));
const roundPositions = [
  // plaza corners & behind the apse
  [-66, 34, 1.15, 0], [66, 34, 1.15, 1],
  [-58, -50, 1.2, 2], [58, -50, 1.2, 0],
  [-30, -70, 1.1, 1], [30, -70, 1.1, 2],
  [-8, -78, 1.1, 0], [8, -78, 1.1, 1],
  // processional avenue
  [-15.4, 91.5, 0.88, 0], [15.4, 91.5, 0.88, 1],
  [-15.4, 105.5, 0.92, 1], [15.4, 105.5, 0.92, 2],
  [-15.4, 115.5, 0.9, 2], [15.4, 115.5, 0.9, 0],
  [-15.4, 127.5, 0.85, 0], [15.4, 127.5, 0.85, 1],
  // far bank promenade
  [-22, 165.3, 1.05, 0], [22, 165.3, 1.05, 1],
  [-50, 165.3, 1.1, 2], [50, 165.3, 1.1, 0],
  [-88, 165.3, 1.15, 1], [88, 165.3, 1.15, 2],
  [-124, 165.3, 1.1, 0], [124, 165.3, 1.1, 1],
  // tree crowns rising behind the town rooftops
  [-118, 68, 1.4, 0], [118, 68, 1.4, 1],
  [-70, 120, 1.3, 2], [70, 120, 1.3, 0],
  [-118, -68, 1.4, 2], [118, -68, 1.4, 0],
  [-70, -120, 1.35, 1], [70, -120, 1.35, 2],
  [-30, -128, 1.25, 0], [30, -128, 1.25, 1],
];
roundPositions.forEach(([x, z, sc, m], i) => makeRoundTree(x, z, sc, m, i * 1.37 + 0.5));

// distant tree silhouettes (grove ring beyond the town, skipping avenue & river)
for (let i = 0; i < 74; i++) {
  const a = (i / 74) * Math.PI * 2 + 0.07 * Math.sin(i * 3.7);
  const r = 146 + (i % 6) * 10 + (i % 3) * 4;
  const gx = Math.cos(a) * r, gz = Math.sin(a) * r;
  if (gz > 128 && gz < 166) continue;                 // river channel
  if (Math.abs(gx) < 16 && gz > 84) continue;         // avenue corridor
  if (gz > 166 && Math.abs(gx) < 22) continue;        // far avenue houses
  makeRoundTree(gx, gz, 1.6 + (i % 4) * 0.28, i, i * 2.13 + 3.1);
}

/* ---- far hills silhouette ring ---- */
const hillsMat = new THREE.MeshBasicMaterial({
  map: (() => { const t = makeHillsTexture(); t.repeat.set(3, 1); t.needsUpdate = true; return t; })(),
  transparent: true, side: THREE.BackSide, depthWrite: false, fog: true,
});
hillsMat.map.wrapT = THREE.ClampToEdgeWrapping;
const hills = new THREE.Mesh(new THREE.CylinderGeometry(520, 520, 96, 128, 1, true), hillsMat);
hills.position.y = 28.8;
hills.renderOrder = -8;
envGroup.add(hills);

/* ---- lamp posts along the processional way ---- */
const lampMetal = std({ color: 0x22262a, roughness: 0.55, metalness: 0.7 });
const lampGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.82, 0.55), toneMapped: false, fog: false });
const lampLights = [];
function addLamp(x, z, withLight = false) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.5, 8), lampMetal); base.position.y = 0.25; g.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 4.3, 8), lampMetal); shaft.position.y = 2.5; g.add(shaft);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 6, 12), lampMetal); collar.rotation.x = Math.PI / 2; collar.position.y = 4.72; g.add(collar);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.72, 6), lampGlowMat); lantern.position.y = 5.16; g.add(lantern);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.42, 6), lampMetal); cap.position.y = 5.72; g.add(cap);
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lampMetal); fin.position.y = 5.98; g.add(fin);
  for (const m of [base, shaft, collar, cap, fin]) { m.castShadow = true; }
  g.position.set(x, -0.34, z);
  envGroup.add(g);
  if (withLight) {
    const pl = new THREE.PointLight(0xffb86a, 0, 22, 1.9);
    pl.position.set(x, 5.0, z);
    scene.add(pl);
    lampLights.push(pl);
  }
  return g;
}
for (const z of [48.5, 62, 76.5]) {
  addLamp(-15.5, z, z === 48.5);
  addLamp(15.5, z, z === 48.5);
}
for (const z of [30, 14, -2]) {
  addLamp(-32, z, false);
  addLamp(32, z, false);
}
// bollards along the steps
for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.95, 8), lampMetal);
  b.position.set(s * (11.2 + k * 2.8), 0.14, 46.0 - k * 0.45);
  b.castShadow = true; envGroup.add(b);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), lampMetal);
  top.position.set(s * (11.2 + k * 2.8), 0.66, 46.0 - k * 0.45); envGroup.add(top);
}

/* ---- surrounding town scene: houses, market, fountain, river & bridge ---- */
const town = buildTown({
  envGroup, aniso, std, texAshlar, texTrim, texPlaza, texWood,
  M_roof, M_trim, M_iron, M_gold, lampGlowMat, leafMatA,
  makeRoundTree, makeCypress, addLamp, lowPower: LOW_POWER,
});
stats.triangles += town.stats.triangles;
stats.vertices += town.stats.vertices;
stats.parts += town.stats.parts;
stats.town = town.stats;
scene.add(envGroup);

/* ---- Opus VIII: Quartier Saint-Michel beyond the old gate ---- */
const tDistrict0 = performance.now();
const district = buildDistrict({
  envGroup, materials, std, aniso, texAshlar, texTrim, texSlate, texPlaza, texWood,
  lampGlowMat, leafMatA, leafMatB, leafMatC, grassMat,
});
const districtMs = performance.now() - tDistrict0;
stats.triangles += district.stats.triangles;
stats.vertices += district.stats.vertices;
stats.parts += district.stats.parts;
stats.district = district.stats;
stats.houses = town.stats.houses + district.stats.houses;
stats.landmarks = district.landmarks.filter(l => !l.hidden).length;
stats.buildMs = buildMs + districtMs;
for (const [lx, ly, lz] of district.lampPoints) {
  const pl = new THREE.PointLight(0xffb86a, 0, 70, 1.9);
  pl.position.set(lx, ly, lz);
  scene.add(pl);
  lampLights.push(pl);
}

/* ---- Heritage windmill: Blender-built windmill_1574 replaces the procedural one ---- */
const heritageWindmill = new THREE.Group();
heritageWindmill.name = 'Moulin_heritage';
heritageWindmill.position.set(132, 4.84, 437);
heritageWindmill.rotation.y = -2.20;
heritageWindmill.scale.setScalar(1.0);
envGroup.add(heritageWindmill);
const windmillFill = new THREE.PointLight(0xffe4c2, 0, 95, 2.0);
windmillFill.position.set(108, 17.5, 414);
scene.add(windmillFill);
let windmillRotor = null;
{
  const loader = new GLTFLoader();
  const ab = windmillHeritageGlb.buffer.slice(windmillHeritageGlb.byteOffset, windmillHeritageGlb.byteOffset + windmillHeritageGlb.byteLength);
  loader.parse(ab, '', (gltf) => {
    const m = gltf.scene;
    let t = 0;
    const tuned = new Set();
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const mat of mats) {
          if (!mat) continue;
          if (!tuned.has(mat)) {
            tuned.add(mat);
            mat.envMapIntensity = 1.2;
            if (mat.color) mat.color.multiplyScalar(1.8);
          }
          if (mat.map) mat.map.anisotropy = aniso;
        }
        const g = o.geometry;
        t += (g.index ? g.index.count : g.attributes.position.count) / 3;
      }
    });
    heritageWindmill.add(m);
    windmillRotor = m.getObjectByName('Rotor') || null;
    stats.triangles += Math.round(t);
    stats.heritageTris = Math.round(t);
    fillStats();
    renderer.shadowMap.needsUpdate = true;
    window.__WINDMILL_READY__ = true;
  }, (err) => {
    console.error('heritage windmill load failed', err);
    window.__WINDMILL_ERROR__ = String(err && err.message || err);
  });
}

const weather = buildWeather({
  scene, camera, renderer, town, skyUniforms, std, aniso,
  glassMats, sun, hemi, starMat, bloom, gradePass,
  waterBumpCanvas: town.waterBump,
  materials: { M_ashlar, M_trim, M_roof, M_wood, M_copper, M_paving, grassMat },
});

/* ================================================================== */
/*  Post-processing                                                    */
/* ================================================================== */

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType, samples: LOW_POWER ? 0 : 4,
});
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));

// screen-space ambient occlusion: grounds every moulding, recess and buttress foot
const gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight);
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 0.86;
gtao.updateGtaoMaterial({ radius: 1.5, distanceExponent: 1.3, thickness: 2.4, scale: 1.12, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 12 });
composer.addPass(gtao);

// sanitize pass: replace NaN / Inf pixels (from software AO edge cases) so bloom never smears them
const sanitizePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      if (!(c.r == c.r) || !(c.g == c.g) || !(c.b == c.b)) c = vec4(0.0, 0.0, 0.0, 1.0);
      c = clamp(c, 0.0, 48.0);
      gl_FragColor = c;
    }`,
});
composer.addPass(sanitizePass);

const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.10, 0.5, 0.92);
composer.addPass(bloom);

// god rays + lens flare: radial light shafts from the sun, anamorphic streak, halo & ghosts.
// Runs in linear HDR before OutputPass; movie.js drives uSun / uStrength / uFlare every frame.
const godPass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uStrength: { value: 0.0 },
    uFlare: { value: 0.0 },
    uAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uSun;
    uniform float uStrength, uFlare, uAspect;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      if (uStrength <= 0.0001 && uFlare <= 0.0001) { gl_FragColor = vec4(base, 1.0); return; }
      // ---- radial light shafts: march toward the sun, accumulate bright sky ----
      const int NS = 44;
      vec2 delta = (uSun - vUv) * (0.88 / float(NS));
      vec2 uv = vUv;
      float w = 1.0, tw = 0.0;
      vec3 acc = vec3(0.0);
      for (int i = 0; i < NS; i++) {
        uv += delta;
        vec3 s = texture2D(tDiffuse, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
        float sky = smoothstep(0.50, 1.45, luma(s));
        acc += s * sky * w;
        tw += w;
        w *= 0.952;
      }
      acc /= max(tw, 1e-3);
      float d0 = length((vUv - uSun) * vec2(uAspect, 1.0));
      float fall = exp(-d0 * d0 * 1.7);
      vec3 col = base + acc * uStrength * fall * 2.4;
      // ---- lens flare: halo, anamorphic streak, ghosts along the sun-centre axis ----
      vec2 rel = (vUv - uSun) * vec2(uAspect, 1.0);
      float r = length(rel);
      float halo = exp(-r * 5.2) * 0.34 + exp(-r * 15.0) * 0.80;
      float streak = exp(-abs(rel.y) * 120.0) * exp(-abs(rel.x) * 2.9) * 0.30
                   + exp(-abs(rel.y) * 34.0) * exp(-abs(rel.x) * 6.5) * 0.14;
      vec2 axis = (vec2(0.5) - uSun) * vec2(uAspect, 1.0);
      float g1 = exp(-pow(length(rel - axis * 1.12) / 0.085, 2.0));
      float g2 = exp(-pow(length(rel - axis * 1.62) / 0.045, 2.0));
      float g3 = exp(-pow(length(rel - axis * 2.10) / 0.13, 2.0));
      float g4 = exp(-pow(length(rel - axis * 0.55) / 0.028, 2.0));
      vec3 ghostCol = vec3(1.0, 0.72, 0.45) * g1 * 0.06
                    + vec3(0.60, 0.80, 1.0) * g2 * 0.10
                    + vec3(1.0, 0.55, 0.40) * g3 * 0.03
                    + vec3(0.85, 1.0, 0.85) * g4 * 0.12;
      vec3 flare = vec3(1.0, 0.82, 0.58) * (halo * 0.50 + streak * 1.7 + ghostCol) * uFlare;
      gl_FragColor = vec4(col + flare, 1.0);
    }`,
});
composer.addPass(godPass);
composer.addPass(new OutputPass());

// filmic grade: contrast, split toning, vignette, fine grain
const gradePass = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 0.94 },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.029 },
    uTime: { value: 0 },
    uWarm: { value: 0.7 },
    uFade: { value: 0.0 },
    uRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uContrast, uSaturation, uVignette, uGrain, uTime, uWarm, uFade;
    uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;
      // faint lens chromatic aberration, growing toward the frame edges (~1 px at the 1080p corner)
      vec2 cc = vUv - 0.5;
      vec2 ca = cc * dot(cc, cc) * (5.5 / uRes.x);
      c.r = texture2D(tDiffuse, vUv + ca).r;
      c.b = texture2D(tDiffuse, vUv - ca).b;
      c = (c - 0.42) * uContrast + 0.42;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      // split toning: cool shadows / warm highlights
      vec3 shadowTint = vec3(-0.010, 0.004, 0.022) * uWarm;
      vec3 highTint = vec3(0.022, 0.010, -0.016) * uWarm;
      c += mix(shadowTint, highTint, smoothstep(0.08, 0.78, l));
      // vignette
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.92);
      float vig = smoothstep(0.82, 0.30, length(q) * 1.22);
      c *= mix(1.0, vig, uVignette);
      // fine film grain (stronger in shadows)
      float g = hash(vUv * vec2(1733.0, 977.0) + uTime) - 0.5;
      c += g * uGrain * (0.45 + 0.55 * (1.0 - clamp(l, 0.0, 1.0)));
      c *= (1.0 - uFade);
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), tex.a);
    }`,
});
composer.addPass(gradePass);

/* ================================================================== */
/*  Day / night environment state                                      */
/* ================================================================== */

const C = (h) => new THREE.Color(h);
const ENV = {
  day: {
    sunPos: new THREE.Vector3(232, 198, 374), sunCol: C(0xffe0b4), sunInt: 4.35,
    top: C(0x2a66b0), horizon: C(0xe9c9a0), bottom: C(0x8f8878), sunSky: C(0xffd8a2), glow: 26, size: 0.00055, power: 0.55,
    cloudAmt: 1.0, cloudCol: C(0xfff6e8), cloudShade: C(0x93a0b4),
    fog: C(0xdfc9aa), fogNear: 200, fogFar: 760,
    hemiSky: C(0xa9c8f2), hemiGround: C(0x6d6455), hemiInt: 0.52,
    exposure: 1.0, bloom: 0.10, threshold: 0.92, envInt: 0.26,
    glass: [0.88, 0.88, 0.88], flame: [2.2, 1.2, 0.42], lamp: [0.85, 0.72, 0.48],
    hills: C(0xffffff), saturation: 0.94, contrast: 1.08, vignette: 0.34, warm: 0.7,
  },
  night: {
    sunPos: new THREE.Vector3(258, 49, 292), sunCol: C(0x9db4f0), sunInt: 0.62,
    top: C(0x030816), horizon: C(0x101d36), bottom: C(0x070b14), sunSky: C(0xc7d8ff), glow: 110, size: 0.00045, power: 0.35,
    cloudAmt: 0.55, cloudCol: C(0x33425e), cloudShade: C(0x0b1322),
    fog: C(0x0b1220), fogNear: 200, fogFar: 700,
    hemiSky: C(0x2e4674), hemiGround: C(0x17130f), hemiInt: 0.24,
    exposure: 1.02, bloom: 0.5, threshold: 0.80, envInt: 0.12,
    glass: [1.95, 1.76, 1.52], flame: [2.6, 1.4, 0.48], lamp: [2.6, 1.7, 0.85],
    hills: C(0x141d30), saturation: 0.96, contrast: 1.06, vignette: 0.42, warm: 0.35,
  },
};
const state = {
  night: params.get('mode') === 'night',
  nightT: params.get('mode') === 'night' ? 1 : 0,
  wireframe: false,
  autoRotate: params.get('rotate') !== '0' && !IS_WEBDRIVER,
  interior: false,
  view: 'hero',
};
const _c1 = new THREE.Color(), _c2 = new THREE.Color();

function applyEnvironment(t, force = false) {
  const d = ENV.day, n = ENV.night;
  const L = (a, b) => a + (b - a) * t;
  const LC = (out, a, b) => out.copy(a).lerp(b, t);
  // sun
  sun.position.lerpVectors(d.sunPos, n.sunPos, t);
  sun.color.copy(d.sunCol).lerp(n.sunCol, t);
  sun.intensity = L(d.sunInt, n.sunInt);
  // sky
  skyUniforms.cTop.value.copy(d.top).lerp(n.top, t);
  skyUniforms.cHorizon.value.copy(d.horizon).lerp(n.horizon, t);
  skyUniforms.cBottom.value.copy(d.bottom).lerp(n.bottom, t);
  skyUniforms.sunColor.value.copy(d.sunSky).lerp(n.sunSky, t);
  skyUniforms.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
  skyUniforms.sunGlow.value = L(d.glow, n.glow);
  skyUniforms.sunSize.value = L(d.size, n.size);
  skyUniforms.sunPower.value = L(d.power, n.power);
  skyUniforms.cloudAmt.value = L(d.cloudAmt, n.cloudAmt);
  skyUniforms.cloudCol.value.copy(d.cloudCol).lerp(n.cloudCol, t);
  skyUniforms.cloudShade.value.copy(d.cloudShade).lerp(n.cloudShade, t);
  hillsMat.color.copy(d.hills).lerp(n.hills, t);
  gradePass.uniforms.uSaturation.value = L(d.saturation, n.saturation);
  gradePass.uniforms.uContrast.value = L(d.contrast, n.contrast);
  gradePass.uniforms.uVignette.value = L(d.vignette, n.vignette);
  gradePass.uniforms.uWarm.value = L(d.warm, n.warm);
  // fog
  scene.fog.color.copy(d.fog).lerp(n.fog, t);
  scene.fog.near = L(d.fogNear, n.fogNear);
  scene.fog.far = L(d.fogFar, n.fogFar);
  // ambient
  hemi.color.copy(d.hemiSky).lerp(n.hemiSky, t);
  hemi.groundColor.copy(d.hemiGround).lerp(n.hemiGround, t);
  hemi.intensity = L(d.hemiInt, n.hemiInt);
  scene.environmentIntensity = L(d.envInt, n.envInt);
  // post
  renderer.toneMappingExposure = L(d.exposure, n.exposure);
  bloom.strength = L(d.bloom, n.bloom);
  bloom.threshold = L(d.threshold, n.threshold);
  // glass & flames
  for (const key of ['glassA', 'glassB', 'glassC', 'roseMain', 'roseSmall']) {
    glassMats[key].color.setRGB(L(d.glass[0], n.glass[0]), L(d.glass[1], n.glass[1]), L(d.glass[2], n.glass[2]));
  }
  M_flame.color.setRGB(L(d.flame[0], n.flame[0]), L(d.flame[1], n.flame[1]), L(d.flame[2], n.flame[2]));
  lampGlowMat.color.setRGB(L(d.lamp[0], n.lamp[0]), L(d.lamp[1], n.lamp[1]), L(d.lamp[2], n.lamp[2]));
  town.setNight(t);
  // artificial lights
  for (const sp of spots) sp.intensity = sp.userData.maxIntensity * Math.pow(t, 1.4);
  const inten = L(44, 30);
  for (const pl of interiorLights) pl.intensity = inten;
  altarFill.intensity = L(58, 46);
  for (const l of lampLights) l.intensity = 26 * Math.pow(t, 1.2);
  windmillFill.intensity = L(760, 70);
  // stars
  starMat.opacity = Math.min(1, Math.max(0, (t - 0.25) / 0.6));
  stars.visible = starMat.opacity > 0.01 && !state.wireframe;
  // shadow map refresh
  renderer.shadowMap.needsUpdate = true;
  if (force) { /* noop */ }
}

applyEnvironment(state.nightT, true);

const movie = buildMovie({
  THREE, scene, camera, renderer, composer, applyEnvironment, weather, town, skyUniforms, gradePass,
  starMat, sun, hemi, state, godPass, bloom,
});

/* wireframe / blueprint mode */
const blueprintMat = new THREE.MeshBasicMaterial({ color: 0x6fb0ff, wireframe: true, transparent: true, opacity: 0.16, toneMapped: false, fog: false, depthWrite: false });
const blueprintBg = new THREE.Color(0x061222);
function setWireframe(on) {
  state.wireframe = on;
  for (const mesh of buildingMeshes) mesh.material = on ? blueprintMat : mesh.userData.mat;
  for (const mesh of glassMeshes) mesh.visible = !on;
  skyMesh.visible = !on;
  stars.visible = !on && starMat.opacity > 0.01;
  envGroup.visible = !on;
  scene.background = on ? blueprintBg : null;
  scene.fog = on ? null : new THREE.Fog(ENV.day.fog.clone().lerp(ENV.night.fog, state.nightT), 180, 660);
  gtao.enabled = !on;
  bloom.strength = on ? 0.0 : (ENV.day.bloom + (ENV.night.bloom - ENV.day.bloom) * state.nightT);
  renderer.shadowMap.needsUpdate = true;
  document.body.classList.toggle('wireframe', on);
  const btn = $('#btn-wire'); if (btn) btn.classList.toggle('active', on);
  // applyEnvironment rebuilds fog each time, so re-apply after disabling
  if (!on) applyEnvironment(state.nightT, true);
  else scene.fog = null;
}

/* ================================================================== */
/*  Camera views & transitions                                         */
/* ================================================================== */

const VIEWS = {
  front: { label: '正面', pos: [5, 26, 184], target: [0, 43, 4], fov: 38, name: 'West Front' },
  hero: { label: '全景', pos: [98, 53, 130], target: [-2, 40, -3], fov: 35, name: 'Three-quarter' },
  aerial: { label: '鸟瞰', pos: [68, 112, 102], target: [0, 14, -8], fov: 36, name: 'Aerial' },
  nave: { label: '中殿', pos: [0.6, 2.2, 26.6], target: [0, 8.6, -29], fov: 54, name: 'Nave Interior', interior: true },
  rose: { label: '玫瑰窗', pos: [0, 24.6, 69], target: [0, 22.2, 40], fov: 32, name: 'Rose Window' },
  flank: { label: '飞扶壁', pos: [63, 23, 19], target: [8, 24, -1], fov: 35, name: 'Flying Buttresses' },
  apse: { label: '后殿', pos: [-52, 36, -86], target: [0, 27, -24], fov: 35, name: 'Chevet & Apse' },
  belfry: { label: '钟楼', pos: [62, 26, 272], target: [0, 35, 380], fov: 42, name: 'Beffroi Sainte-Aurélie' },
  halles: { label: '集市', pos: [-8, 15, 334], target: [-62, 7.6, 318], fov: 46, name: 'Grandes Halles' },
  abbey: { label: '修道院', pos: [8, 30, 374], target: [70, 10, 336], fov: 44, name: 'Abbaye Saint-Michel' },
  mill: { label: '水车磨坊', pos: [96, 7.5, 160], target: [116.5, 4.2, 129], fov: 40, name: 'Moulin de la Rivière' },
  gate: { label: '北门', pos: [28, 16, 440], target: [0, 12, 404], fov: 46, name: 'Porte du Nord' },
  city: { label: '新城鸟瞰', pos: [84, 104, 252], target: [-4, 10, 336], fov: 40, name: 'Quartier Saint-Michel · Aerial' },
  windmill: { label: '风车', pos: [98, 19, 403], target: [131, 17, 437], fov: 38, name: 'Moulin à vent' },
  grand: { label: '圣城全景', pos: [246, 196, 586], target: [0, 14, 172], fov: 34, name: 'Sainte-Aurélie · The Whole City' },
};
const VIEW_ORDER = ['front', 'hero', 'aerial', 'nave', 'rose', 'flank', 'apse', 'belfry', 'halles', 'abbey', 'mill', 'gate', 'city', 'windmill', 'grand'];

let tween = null;
const _vPos = new THREE.Vector3(), _vTarget = new THREE.Vector3();

function cancelTween() { tween = null; }
function isInteriorView(v) { return !!v.interior; }

function goToView(name, immediate = false) {
  const v = VIEWS[name]; if (!v) return;
  state.view = name;
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === name));
  const destPos = new THREE.Vector3(...v.pos), destTarget = new THREE.Vector3(...v.target);
  const fromInterior = state.interior;
  state.interior = isInteriorView(v);
  controls.maxPolarAngle = state.interior ? Math.PI * 0.86 : Math.PI * 0.495;
  document.body.classList.toggle('interior', state.interior);
  const dist = camera.position.distanceTo(destPos);
  if (immediate || dist < 0.5) {
    camera.position.copy(destPos); controls.target.copy(destTarget); camera.fov = v.fov;
    camera.updateProjectionMatrix(); controls.update(); tween = null; return;
  }
  if (state.interior || fromInterior) {
    // fade cut (avoids clipping through masonry)
    const veil = $('#veil');
    veil.classList.add('show');
    setTimeout(() => {
      camera.position.copy(destPos); controls.target.copy(destTarget); camera.fov = v.fov;
      camera.updateProjectionMatrix(); controls.update(); tween = null;
      veil.classList.remove('show');
    }, 260);
    return;
  }
  const arc = Math.min(28, dist * 0.13);
  tween = {
    t: 0, dur: 1.65,
    p0: camera.position.clone(), p1: destPos,
    t0: controls.target.clone(), t1: destTarget,
    f0: camera.fov, f1: v.fov, arc,
  };
}
function setCameraExact(pos, target, fov = 36) {
  cancelTween();
  camera.position.set(pos[0], pos[1], pos[2]);
  controls.target.set(target[0], target[1], target[2]);
  camera.fov = fov; camera.updateProjectionMatrix(); controls.update();
}

/* ================================================================== */
/*  UI wiring                                                          */
/* ================================================================== */

function buildViewButtons() {
  const bar = $('#views');
  if (!bar) return;
  const order = VIEW_ORDER;
  bar.innerHTML = '';
  order.forEach((key, i) => {
    const v = VIEWS[key];
    if (i === 7) {
      const sep = document.createElement('span');
      sep.className = 'v-sep';
      bar.appendChild(sep);
    }
    const b = document.createElement('button');
    b.dataset.view = key;
    b.innerHTML = `<span class="num">${String(i + 1).padStart(2, '0')}</span><span class="lbl">${v.label}</span>`;
    b.title = v.name;
    b.addEventListener('click', () => { stopAutoRotate(); goToView(key); });
    bar.appendChild(b);
  });
}
buildViewButtons();

function stopAutoRotate() {
  if (state.autoRotate) {
    state.autoRotate = false;
    controls.autoRotate = false;
    const b = $('#btn-rotate'); if (b) b.classList.remove('active');
  }
}
function setAutoRotate(on) {
  state.autoRotate = on;
  controls.autoRotate = on;
  const b = $('#btn-rotate'); if (b) b.classList.toggle('active', on);
}
function toggleNight(force) {
  state.night = typeof force === 'boolean' ? force : !state.night;
  const b = $('#btn-time');
  if (b) b.classList.toggle('night', state.night);
  document.body.classList.toggle('night-ui', state.night);
  applyEnvironment(state.nightT, true);
  // night transition is animated in tick loop
}

renderer.domElement.addEventListener('pointerdown', () => { cancelTween(); stopAutoRotate(); });
renderer.domElement.addEventListener('wheel', () => { cancelTween(); }, { passive: true });

$('#btn-time')?.addEventListener('click', () => toggleNight());
$('#btn-wire')?.addEventListener('click', () => setWireframe(!state.wireframe));
$('#btn-rotate')?.addEventListener('click', () => { setAutoRotate(!state.autoRotate); });
$('#btn-export')?.addEventListener('click', () => exportGLBAndDownload());
$('#btn-info')?.addEventListener('click', () => document.body.classList.toggle('info-open'));

/* ================================================================== */
/*  GLB export                                                         */
/* ================================================================== */

async function exportGLB() {
  const wasWire = state.wireframe;
  if (wasWire) setWireframe(false);
  // neutralise HDR-ish glass colours for export
  const saved = {};
  for (const key of ['glassA', 'glassB', 'glassC', 'roseMain', 'roseSmall']) saved[key] = glassMats[key].color.clone();
  const savedFlame = M_flame.color.clone();
  for (const key of Object.keys(saved)) glassMats[key].color.setRGB(1, 1, 1);
  M_flame.color.setRGB(1.0, 0.72, 0.36);

  const exporter = new GLTFExporter();
  const result = await new Promise((resolve, reject) => {
    exporter.parse(cathedralGroup, resolve, reject, { binary: true, onlyVisible: true, trs: false, maxTextureSize: 2048 });
  });
  for (const key of Object.keys(saved)) glassMats[key].color.copy(saved[key]);
  M_flame.color.copy(savedFlame);
  if (wasWire) setWireframe(true);
  return result;
}

async function exportGLBAndDownload() {
  const btn = $('#btn-export');
  if (btn) { btn.disabled = true; btn.classList.add('busy'); }
  const toast = $('#toast');
  const showToast = (msg) => { if (!toast) return; toast.textContent = msg; toast.classList.add('show'); };
  showToast('正在打包纹理与几何体，生成 GLB…');
  try {
    const buf = await exportGLB();
    const blob = new Blob([buf], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'Cathedrale_Sainte-Aurelie.glb';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    showToast(`已导出 GLB · ${(blob.size / 1048576).toFixed(1)} MB`);
  } catch (err) {
    console.error(err);
    showToast('导出失败：' + (err && err.message ? err.message : err));
  } finally {
    if (btn) { btn.disabled = false; btn.classList.remove('busy'); }
    setTimeout(() => toast?.classList.remove('show'), 3600);
  }
}

/* ---- Opus VIII: export the whole walled district (six landmarks + 57 houses) ---- */
async function exportDistrictGLB() {
  const exporter = new GLTFExporter();
  return await new Promise((resolve, reject) => {
    exporter.parse(district.group, resolve, reject, { binary: true, onlyVisible: true, trs: false, maxTextureSize: 2048 });
  });
}
async function exportDistrictAndDownload() {
  try {
    window.__districtExportState = 'exporting';
    const buf = await exportDistrictGLB();
    const blob = new Blob([buf], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'Quartier_Saint-Michel_OpusVIII.glb';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    window.__districtGLBSize = blob.size;
    window.__districtExportState = 'done';
  } catch (err) {
    console.error(err);
    window.__districtExportState = 'error';
    window.__districtExportError = String(err && err.stack || err);
  }
}

/* ================================================================== */
/*  UI stats                                                           */
/* ================================================================== */

function fillStats() {
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  set('st-tris', fmt(stats.triangles));
  set('st-verts', fmt(stats.vertices));
  set('st-parts', fmt(stats.parts));
  set('st-height', stats.height.toFixed(1) + ' m');
  set('st-length', (DIM.FACE_Z + 0.6 + 46.2 + 0.6).toFixed(1) + ' m');
  set('st-vault', '33.0 m');
  set('st-rose', (DIM.CENTER.roseR * 2).toFixed(2) + ' m');
  set('st-build', Math.round(stats.buildMs) + ' ms');
  set('st-landmarks', String(stats.landmarks ?? 5));
  set('st-houses', fmt(stats.houses ?? 0));
  set('st-district', fmt(stats.district ? stats.district.triangles : 0));
  set('st-zone', 'Quartier Saint-Michel');
  const foot = $('#foot-tris'); if (foot) foot.textContent = fmt(stats.triangles);
}

/* ================================================================== */
/*  Resize & render loop                                               */
/* ================================================================== */

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  godPass.uniforms.uAspect.value = w / Math.max(1, h);
  gradePass.uniforms.uRes.value.set(w, h);
}
window.addEventListener('resize', onResize);

const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clock = new THREE.Clock();
let frames = 0, fpsT = 0;
const tmpP = new THREE.Vector3(), tmpT = new THREE.Vector3();

function tick() {
  const dt = Math.min(0.05, clock.getDelta());
  // night transition
  const targetNT = state.night ? 1 : 0;
  if (Math.abs(state.nightT - targetNT) > 0.0005) {
    const speed = 1.15;
    state.nightT += Math.sign(targetNT - state.nightT) * Math.min(Math.abs(targetNT - state.nightT), dt * speed);
    if (!state.wireframe) applyEnvironment(state.nightT, true);
    else { renderer.shadowMap.needsUpdate = true; }
  }
  // camera tween
  if (tween) {
    tween.t += dt / tween.dur;
    const k = easeInOut(Math.min(1, tween.t));
    tmpP.lerpVectors(tween.p0, tween.p1, k);
    tmpP.y += Math.sin(Math.PI * k) * tween.arc;
    tmpT.lerpVectors(tween.t0, tween.t1, k);
    camera.position.copy(tmpP);
    controls.target.copy(tmpT);
    camera.fov = tween.f0 + (tween.f1 - tween.f0) * k;
    camera.updateProjectionMatrix();
    if (tween.t >= 1) tween = null;
  }
  const nowMs = performance.now();
  skyUniforms.uTime.value = nowMs * 0.00035;
  gradePass.uniforms.uTime.value = Math.floor(nowMs * 0.008);
  town.update(nowMs * 0.001, dt);
  district.update(nowMs * 0.001, dt);
  if (windmillRotor) windmillRotor.rotateZ(dt * 0.55);
  weather.update(nowMs * 0.001);
  if (controls.autoRotate && !tween) controls.autoRotateSpeed = state.interior ? 0.2 : 0.32;
  controls.update();
  composer.render();
  frames++;
  requestAnimationFrame(tick);
}

/* ================================================================== */
/*  Boot                                                               */
/* ================================================================== */

function boot() {
  fillStats();
  const movieMode = params.get('movie') === '1';
  if (params.get('ui') === '0' || movieMode) document.body.classList.add('no-ui');
  if (state.night) { toggleNight(true); state.nightT = 1; applyEnvironment(1, true); }
  goToView(VIEWS[params.get('view')] ? params.get('view') : 'hero', true);
  setAutoRotate(!movieMode && state.autoRotate);
  if (params.get('wire') === '1') setWireframe(true);
  // first shadow render + composer warm-up
  renderer.shadowMap.needsUpdate = true;
  if (!movieMode) composer.render();
  if (!movieMode) requestAnimationFrame(tick);
  setTimeout(() => document.body.classList.add('ready'), 80);
}

window.__cathedral = {
  THREE, scene, camera, controls, renderer, composer, bloom, godPass, stats, state, VIEWS, VIEW_ORDER, town, weather, movie, district,
  heritageWindmill, getWindmillRotor: () => windmillRotor,
  skyUniforms, gradePass, applyEnvironment, sun, hemi, starMat,
  goToView, setCameraExact, setAutoRotate, setWireframe, toggleNight,
  exportGLB,
  exportDistrictGLB, exportDistrictAndDownload,
  async exportGLBBase64() {
    const buf = await exportGLB();
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  },
  setNightT(t) { state.night = t > 0.5; state.nightT = t; applyEnvironment(t, true); document.body.classList.toggle('night-ui', state.night); $('#btn-time')?.classList.toggle('night', state.night); },
  renderOnce() { controls.update(); composer.render(); },
};

// The bundle is wrapped by the build script so the loading overlay can paint first.
window.__BOOT_APP__ = function bootApp() {
  try {
    boot();
    window.__READY__ = true;
  } catch (err) {
    console.error(err);
    const el = $('#load-msg'); if (el) el.textContent = '初始化失败：' + err.message;
    window.__ERROR__ = String(err && err.stack || err);
  }
};
