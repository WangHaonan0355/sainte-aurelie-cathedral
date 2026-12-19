import * as THREE from 'three';
import {
  Bucket, M, mul, boxGeo, cylGeo, torusGeo, sphereGeo, coneGeo, gableGeo, circleHole,
  pointedGlassGeo, archRingGeo, panelGeo, pointedHole,
} from './utils.js';
import { makeRoadTexture, makeBannerTexture, makeStripeTexture } from './textures.js';
import { makeClockTexture } from './textures_v4.js';
import { buildRoundTower, buildBeffroi, buildHalles, buildAbbey, buildWatermill, buildNorthGate, buildWindmill } from './landmarks.js';

const GY = -0.34;
const Box = (w, h, d, x = 0, y = 0, z = 0) => boxGeo(w, h, d, x, y, z);

function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ================================================================== */
/*  Opus VIII — the New Town beyond the old gate                       */
/*  Quartier Saint-Michel: Place du Beffroi, Halles, Abbaye, Moulin    */
/* ================================================================== */

export function buildDistrict(opts) {
  const {
    envGroup, materials, std, aniso, texAshlar, texTrim, texSlate, texPlaza, texWood,
    lampGlowMat, leafMatA, leafMatB, leafMatC, grassMat,
  } = opts;

  const group = new THREE.Group();
  group.name = 'Quartier_Saint-Michel';
  envGroup.add(group);

  /* ---------------- local materials ---------------- */
  const wallMat = (color) => std({
    map: texTrim.map, normalMap: texTrim.normalMap, normalScale: new THREE.Vector2(0.42, 0.42),
    color, roughness: 0.93, metalness: 0.0, envMapIntensity: 0.18,
  });
  const houseStone = std({
    map: texAshlar.map, normalMap: texAshlar.normalMap, normalScale: new THREE.Vector2(0.68, 0.68),
    color: 0xe9e0d0, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.2,
  });
  const timberMat = std({ map: texWood.map, color: 0x463325, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.12 });
  const doorMat = std({ map: texWood.map, color: 0x664428, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.16 });
  const boatWoodMat = std({ map: texWood.map, color: 0x6a4d34, roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.15 });
  const terracotta = std({ color: 0xa35c3d, roughness: 0.85, envMapIntensity: 0.15 });
  const winDarkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.045, 0.055, 0.075) });
  const shutter = (color) => std({ color, roughness: 0.8, metalness: 0.0, envMapIntensity: 0.1 });
  const glassRoofMat = std({
    color: 0xa9cbd6, roughness: 0.07, metalness: 0.28, transparent: true, opacity: 0.52,
    envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false,
  });
  const lawnMat = std({ color: 0x6f7f55, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.04 });
  const waterBlueMat = std({ color: 0x2f5568, roughness: 0.1, metalness: 0.35, envMapIntensity: 1.0, side: THREE.DoubleSide });
  const clockTex = makeClockTexture(1024);
  const clockTexS = makeClockTexture(512);
  const clockMat = std({ map: clockTex, emissiveMap: clockTex, emissive: new THREE.Color(0.32, 0.26, 0.13), roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  const clockMatS = std({ map: clockTexS, emissiveMap: clockTexS, emissive: new THREE.Color(0.30, 0.24, 0.12), roughness: 0.42, metalness: 0.15, side: THREE.DoubleSide });
  const bannerTex = makeBannerTexture('#1c3158', '#c9a249');
  const bannerMatL = std({ map: bannerTex, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.1, emissiveMap: bannerTex, emissive: new THREE.Color(0.28, 0.28, 0.28) });
  const awningRed = std({ map: makeStripeTexture('#8a2a28', '#e6dac1', 8), roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.1 });
  const awningBlue = std({ map: makeStripeTexture('#2c4862', '#e6dac1', 8), roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.1 });
  const cloakMats = [0x4a3a2d, 0x2e3037, 0x2b3a54, 0x8a6a3c, 0x5c2a30, 0x44503d, 0xb3a892].map(c => std({ color: c, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.08 }));
  const skinMat = std({ color: 0xc7a184, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.1 });
  const hatMat = std({ color: 0x2a2521, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.08 });
  const legsMat = std({ color: 0x332e2a, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.08 });

  /* ---------------- buckets ---------------- */
  const defs = {
    ashlar: { mat: materials.ashlar, uv: 0.25 },
    trim: { mat: materials.trim, uv: 0.55 },
    dark: { mat: materials.dark, uv: 0.25 },
    roof: { mat: materials.roof, uv: 0.34 },
    copper: { mat: materials.copper, project: false },
    gold: { mat: materials.gold, project: false },
    iron: { mat: materials.iron, project: false },
    wood: { mat: materials.wood, uv: 0.5 },
    door: { mat: doorMat, uv: 0.5 },
    timber: { mat: timberMat, uv: 0.5 },
    stoneHouse: { mat: houseStone, uv: 0.25 },
    wallCream: { mat: wallMat(0xeee2cb), uv: 0.3 },
    wallOchre: { mat: wallMat(0xdcb888), uv: 0.3 },
    wallRose: { mat: wallMat(0xd7b19b), uv: 0.3 },
    wallGrey: { mat: wallMat(0xc9c4b8), uv: 0.3 },
    wallBlue: { mat: wallMat(0xb8c2ca), uv: 0.3 },
    terracotta: { mat: terracotta, project: false },
    shutterGreen: { mat: shutter(0x3a5241), project: false },
    shutterBlue: { mat: shutter(0x41566a), project: false },
    shutterRed: { mat: shutter(0x76392c), project: false },
    shutterGrey: { mat: shutter(0x9c9483), project: false },
    winDark: { mat: winDarkMat, project: false, cast: false, receive: false },
    winLit: { mat: lampGlowMat, project: false, cast: false, receive: false },
    glow: { mat: lampGlowMat, project: false, cast: false, receive: false },
    glassRoof: { mat: glassRoofMat, project: false, cast: false, receive: false },
    glassA: { mat: materials.glassA, project: false, cast: false, receive: false },
    glassB: { mat: materials.glassB, project: false, cast: false, receive: false },
    glassC: { mat: materials.glassC, project: false, cast: false, receive: false },
    roseMain: { mat: materials.roseMain, project: false, cast: false, receive: false },
    roseSmall: { mat: materials.roseSmall, project: false, cast: false, receive: false },
    clock: { mat: clockMat, project: false, cast: false, receive: false },
    clockSmall: { mat: clockMatS, project: false, cast: false, receive: false },
    leafA: { mat: leafMatA, project: false },
    leafB: { mat: leafMatB, project: false },
    leafC: { mat: leafMatC, project: false },
    lawn: { mat: lawnMat, project: false, cast: false },
    waterBlue: { mat: waterBlueMat, project: false, cast: false },
    bannerBlue: { mat: bannerMatL, project: false, cast: false },
    awningRed: { mat: awningRed, project: false },
    awningBlue: { mat: awningBlue, project: false },
    boatWood: { mat: boatWoodMat, uv: 0.5 },
    skin: { mat: skinMat, project: false },
    hat: { mat: hatMat, project: false },
    legs: { mat: legsMat, project: false },
  };
  for (let i = 0; i < cloakMats.length; i++) defs['cloak' + i] = { mat: cloakMats[i], project: false };
  const buckets = {};
  for (const [name, d] of Object.entries(defs)) {
    buckets[name] = new Bucket(name, {
      project: d.project !== false, uvScale: d.uv ?? 0.25,
      castShadow: d.cast !== false, receiveShadow: d.receive !== false,
    });
  }
  let partsCount = 0;
  const ctx = { add(name, geo, matrix) { const b = buckets[name]; if (!b) throw new Error('District: unknown bucket ' + name); b.add(geo, matrix || null); partsCount++; } };
  const animated = [];
  const lampPoints = [];
  let housesBuilt = 0;

  /* ---------------- paving planes ---------------- */
  const planeMat = (tex, rx, ry, color, rough = 0.92) => {
    const t = tex.clone(); t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.repeat.set(rx, ry);
    return std({ map: t, color, roughness: rough, metalness: 0.0, envMapIntensity: 0.16 });
  };
  const addPlane = (w, d, x, z, y, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; group.add(m); return m;
  };
  const roadTex = makeRoadTexture(aniso);
  addPlane(252, 157, 8, 323, GY + 0.006, planeMat(texPlaza, 62, 38.5, 0xe6ded0));
  addPlane(25.0, 158, 0, 326, GY + 0.022, planeMat(roadTex, 2.4, 14, 0xece5d8, 0.9));
  addPlane(246, 11.4, 7, 290, GY + 0.018, planeMat(roadTex, 23, 1.0, 0xe6dfd2, 0.9));
  {
    const t = texPlaza.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.repeat.set(15, 15);
    const circ = new THREE.Mesh(new THREE.CircleGeometry(37, 96), std({ map: t, color: 0xeae2d4, roughness: 0.9, metalness: 0, envMapIntensity: 0.16 }));
    circ.rotation.x = -Math.PI / 2; circ.position.set(0, GY + 0.032, 342); circ.receiveShadow = true; group.add(circ);
  }
  addPlane(20, 42, 39, 326, GY + 0.022, planeMat(texPlaza, 4.5, 9.5, 0xe9e1d4));

  /* ---------------- helper builders ---------------- */
  function addBannerPole(x, z, yaw = 0, scale = 1) {
    const b = M(x, GY, z, 0, yaw, 0);
    ctx.add('iron', cylGeo(0.07 * scale, 0.1 * scale, 9.2 * scale, 8), mul(b, M(0, 4.6 * scale, 0)));
    ctx.add('trim', cylGeo(0.34 * scale, 0.46 * scale, 0.5 * scale, 10), mul(b, M(0, 0.25 * scale, 0)));
    ctx.add('gold', sphereGeo(0.16 * scale, 0, 9.3 * scale, 0, 10, 8));
    ctx.add('iron', cylGeo(0.045 * scale, 0.045 * scale, 2.3 * scale, 6), mul(b, M(1.05 * scale, 8.25 * scale, 0, 0, 0, Math.PI / 2)));
    const bg = new THREE.PlaneGeometry(1.75 * scale, 3.15 * scale, 6, 4);
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 1.7 + p.getX(i) * 1.2) * 0.13 * scale);
    bg.computeVertexNormals();
    ctx.add('bannerBlue', bg, mul(b, M(1.08 * scale, 6.35 * scale, 0)));
  }

  function addTree(x, z, scale = 1, kind = 0, seed = 1) {
    if (kind === 1) {
      ctx.add('timber', cylGeo(0.18 * scale, 0.3 * scale, 2.0 * scale, 6), M(x, GY + 1.0 * scale, z));
      for (let k = 0; k < 2; k++) {
        const r = (1.45 - k * 0.25) * scale, hh = (10.5 - k * 2.6) * scale;
        const cg = new THREE.ConeGeometry(r, hh, 9, 4, false);
        const cp = cg.attributes.position;
        for (let v = 0; v < cp.count; v++) {
          const yy = cp.getY(v), rr = Math.hypot(cp.getX(v), cp.getZ(v));
          const kk = 1 + 0.16 * Math.sin(yy * 1.9 + seed + k) * Math.sin(cp.getX(v) * 3.1 + seed * 0.4) + 0.1 * Math.sin(yy * 4.3 + k);
          if (rr > 0.02) { cp.setX(v, cp.getX(v) * kk); cp.setZ(v, cp.getZ(v) * kk); }
        }
        cg.computeVertexNormals();
        ctx.add(k ? 'leafC' : 'leafA', cg, M(x + k * 0.16 * scale, GY + (2.1 + hh / 2 - k * 0.3) * scale, z + k * 0.1 * scale, 0, (seed + k) * 0.7, 0));
      }
      return;
    }
    ctx.add('timber', cylGeo(0.2 * scale, 0.36 * scale, 3.6 * scale, 7), M(x, GY + 1.8 * scale, z));
    const blobs = [[0, 6.0, 0, 2.3], [1.5, 5.2, 0.5, 1.75], [-1.45, 5.3, -0.5, 1.8], [0.4, 4.7, -1.4, 1.55], [-0.5, 4.7, 1.35, 1.55], [-0.3, 7.2, 0.4, 1.5]];
    blobs.forEach(([bx, by, bz, br], i) => {
      const g = new THREE.IcosahedronGeometry(br * scale, 1);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const k = 1 + 0.15 * Math.sin(p.getX(v) * 1.3 + seed + i) * Math.cos(p.getY(v) * 1.7 + seed) * Math.sin(p.getZ(v) * 1.5 + seed * 0.7);
        p.setXYZ(v, p.getX(v) * k, p.getY(v) * k, p.getZ(v) * k);
      }
      g.computeVertexNormals();
      const leafIdx = ((i + Math.floor(seed)) % 3 + 3) % 3;
      ctx.add(['leafA', 'leafB', 'leafC'][leafIdx], g, M(x + bx * scale, GY + by * scale, z + bz * scale, 0, seed + i * 0.8, 0));
    });
  }

  function addLampPost(x, z, h = 5.4) {
    ctx.add('trim', cylGeo(0.42, 0.56, 0.42, 8), M(x, GY + 0.21, z));
    ctx.add('iron', cylGeo(0.1, 0.16, h - 0.5, 8), M(x, GY + 0.4 + (h - 0.5) / 2, z));
    ctx.add('iron', torusGeo(0.2, 0.055, 6, 12), M(x, GY + h - 0.76, z, Math.PI / 2, 0, 0));
    ctx.add('glow', Box(0.46, 0.66, 0.46), M(x, GY + h - 0.4, z));
    ctx.add('iron', Box(0.6, 0.07, 0.6), M(x, GY + h - 0.73, z));
    ctx.add('iron', coneGeo(0.52, 0.5, 4), M(x, GY + h + 0.18, z, 0, Math.PI / 4, 0));
    ctx.add('iron', sphereGeo(0.09, x, GY + h + 0.5, z, 8, 6));
  }

  function addPerson(x, z, yaw = 0, r = Math.random) {
    const b = M(x, GY, z, 0, yaw, 0);
    const A = (bucket, geo, m) => ctx.add(bucket, geo, m ? mul(b, m) : b);
    const ci = Math.floor(r() * 7) % 7;
    const h = 1.0 + r() * 0.12;
    A('legs', Box(0.46 * h, 0.82 * h, 0.32, 0, 0.41 * h, 0));
    A('legs', Box(0.2 * h, 0.16 * h, 0.42, -0.12 * h, 0.08, 0.05));
    A('legs', Box(0.2 * h, 0.16 * h, 0.42, 0.12 * h, 0.08, 0.05));
    A('cloak' + ci, new THREE.CylinderGeometry(0.26 * h, 0.42 * h, 1.08 * h, 9), M(0, 1.32 * h, 0));
    A('cloak' + ci, Box(0.6 * h, 0.18 * h, 0.36 * h, 0, 1.78 * h, 0));
    A('cloak' + ci, Box(0.15 * h, 0.76 * h, 0.18 * h, -0.34 * h, 1.38 * h, 0, 0, 0, 0.14));
    A('cloak' + ci, Box(0.15 * h, 0.76 * h, 0.18 * h, 0.34 * h, 1.38 * h, 0, 0, 0, -0.14));
    A('skin', sphereGeo(0.175 * h, 0, 2.04 * h, 0, 10, 8));
    if (r() < 0.55) A('hat', new THREE.CylinderGeometry(0.3 * h, 0.32 * h, 0.08, 10), M(0, 2.2 * h, 0));
    if (r() < 0.45) A('hat', coneGeo(0.2 * h, 0.3 * h, 8, 0, 2.31 * h, 0));
    // optional basket / bundle
    if (r() < 0.35) A('wood', Box(0.42, 0.34, 0.42, 0.38 * h, 1.15 * h, 0.1));
  }

  function addBoat(x, z, yaw, len = 7.8, seed = 1) {
    const b = M(x, -1.36, z, 0, yaw, 0);
    const N = 8, beam = 1.28;
    const pos = [];
    const sec = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * 2 - 1;
      sec.push({ half: Math.max(0.06, beam * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4)), 0.72)), zz: t * len / 2 });
    }
    const quad = (a, b2, c, d) => { pos.push(...a, ...b2, ...c, ...a, ...c, ...d); };
    for (let i = 0; i < N; i++) {
      const s0 = sec[i], s1 = sec[i + 1];
      const Lg0 = [-s0.half, 0.8, s0.zz], Lg1 = [-s1.half, 0.8, s1.zz], Lc0 = [-s0.half * 0.55, 0.12, s0.zz], Lc1 = [-s1.half * 0.55, 0.12, s1.zz];
      const Rg0 = [s0.half, 0.8, s0.zz], Rg1 = [s1.half, 0.8, s1.zz], Rc0 = [s0.half * 0.55, 0.12, s0.zz], Rc1 = [s1.half * 0.55, 0.12, s1.zz];
      quad(Lg0, Lg1, Lc1, Lc0); quad(Rc0, Rc1, Rg1, Rg0); quad(Lc0, Lc1, Rc1, Rc0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    ctx.add('boatWood', g, b);
    ctx.add('timber', Box(0.2, 0.12, len * 0.9, 0, 0.82, 0), b);
    for (const sx of [-1, 1]) ctx.add('timber', Box(0.16, 0.2, len * 0.88, sx * beam * 0.72, 0.78, 0), b);
    for (const zz of [-len * 0.24, 0, len * 0.24]) ctx.add('timber', Box(beam * 1.15, 0.1, 0.42, 0, 0.52, zz), b);
    // mast, yard, furled sail, pennant
    const mastH = 6.6 + (seed % 3) * 0.5;
    ctx.add('timber', cylGeo(0.1, 0.16, mastH, 8), mul(b, M(0, 0.7 + mastH / 2, 0.3)));
    ctx.add('timber', cylGeo(0.07, 0.07, 2.9, 6), mul(b, M(0, 4.6, 0.3, 0, 0, Math.PI / 2)));
    ctx.add('winLit', cylGeo(0.2, 0.24, 2.4, 8), mul(b, M(0, 4.28, 0.3, 0, 0, Math.PI / 2)));
    ctx.add('bannerBlue', Box(0.04, 0.55, 1.1, 0, 0.7 + mastH - 0.35, 0.85), b);
    // two oars
    for (const sx of [-1, 1]) ctx.add('timber', Box(0.08, 0.08, 4.4), mul(b, M(sx * 0.8, 1.02, -0.3, 0.12, sx * 0.15, 0)));
  }

  function addHouse(cx, cz, yaw, width, depth, opt = {}) {
    const r = opt.rng || makeRng(1);
    const base = M(cx, GY, cz, 0, yaw, 0);
    const A = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
    const groundH = 3.55 + (r() - 0.5) * 0.35;
    const nUp = opt.floors ?? (2 + (r() < 0.42 ? 1 : 0));
    const floorH = 2.86 + r() * 0.2;
    const H = groundH + nUp * floorH;
    const wallB = opt.wall || ['wallCream', 'wallOchre', 'wallRose', 'wallGrey', 'wallBlue'][(r() * 5) | 0];
    const groundB = opt.ground || (r() < 0.55 ? 'stoneHouse' : wallB);
    // body
    A(wallB, Box(width, H, depth - 0.04, 0, H / 2, -depth / 2));
    A(groundB, Box(width + 0.1, groundH, 0.26, 0, groundH / 2, 0.06));
    A('trim', Box(width + 0.26, 0.5, depth + 0.22, 0, 0.25, -depth / 2));
    // string courses & quoins
    for (let f = 0; f <= nUp; f++) {
      const y = groundH + f * floorH;
      A('trim', Box(width + 0.2, 0.17, 0.3, 0, y, 0.1));
    }
    for (const sx of [-1, 1]) for (let k = 0; k < 8; k++) {
      const y = 0.8 + k * (H - 1.1) / 8;
      A('trim', Box((k % 2 ? 0.64 : 0.46), 0.4, 0.28, sx * (width / 2 - 0.2), y, 0.12));
    }
    // timber framing on the upper storeys
    if (opt.timber) {
      for (let f = 0; f < nUp; f++) {
        const y0 = groundH + f * floorH;
        A('timber', Box(width + 0.12, 0.22, 0.18, 0, y0 + 0.11, 0.14));
        A('timber', Box(width + 0.12, 0.22, 0.18, 0, y0 + floorH - 0.1, 0.14));
        const n = Math.max(2, Math.round(width / 2.35));
        for (let k = 0; k <= n; k++) {
          const x = -width / 2 + 0.16 + k * (width - 0.32) / n;
          A('timber', Box(0.17, floorH, 0.16, x, y0 + floorH / 2, 0.14));
        }
        A('timber', Box(0.15, Math.hypot(1.5, floorH * 0.72), 0.14, -width / 2 + 0.55, y0 + floorH / 2, 0.15, 0, 0, 0.4));
        A('timber', Box(0.15, Math.hypot(1.5, floorH * 0.72), 0.14, width / 2 - 0.55, y0 + floorH / 2, 0.15, 0, 0, -0.4));
      }
    }
    // windows
    const nWin = Math.max(2, Math.floor((width - 1.1) / 2.05));
    const winW = Math.min(1.1, (width / nWin) * 0.44), winH = 1.72;
    const shut = opt.shutter !== undefined ? opt.shutter : (r() < 0.62 ? ['shutterGreen', 'shutterBlue', 'shutterRed', 'shutterGrey'][(r() * 4) | 0] : null);
    const litProb = opt.lit ?? 0.26;
    for (let f = 1; f <= nUp; f++) {
      const yb = groundH + (f - 1) * floorH + 0.82;
      for (let i = 0; i < nWin; i++) {
        const wx = -width / 2 + (i + 0.5) * width / nWin;
        const lit = r() < litProb;
        A(lit ? 'winLit' : 'winDark', Box(winW, winH, 0.07, wx, yb + winH / 2, 0.2));
        A('trim', Box(0.055, winH, 0.05, wx, yb + winH / 2, 0.245));
        A('trim', Box(winW, 0.055, 0.05, wx, yb + winH * 0.58, 0.245));
        A('trim', Box(winW + 0.38, 0.14, 0.36, wx, yb - 0.07, 0.24));
        A('trim', Box(winW + 0.32, 0.14, 0.26, wx, yb + winH + 0.09, 0.18));
        if (shut) for (const sx of [-1, 1]) A(shut, Box(winW * 0.5, winH, 0.055, wx + sx * (winW * 0.77), yb + winH / 2, 0.215));
      }
    }
    // ground floor: door + shop / small windows
    const doorX = opt.doorX ?? (-width / 2 + 1.5 + r() * (width - 3));
    A('trim', Box(1.72, 0.22, 0.55, doorX, 0.2, 0.32));
    A('trim', Box(1.62, 2.78, 0.16, doorX, 1.44, 0.16));
    A('door', Box(1.24, 2.46, 0.13, doorX, 1.36, 0.28));
    A('gold', sphereGeo(0.055, doorX + 0.38, 1.35, 0.36, 8, 6));
    A('trim', Box(1.72, 0.32, 0.75, doorX, 2.92, 0.32));
    let shopDone = false;
    for (let i = 0; i < nWin; i++) {
      const wx = -width / 2 + (i + 0.5) * width / nWin;
      if (Math.abs(wx - doorX) < 1.55) continue;
      if (opt.shop && !shopDone) {
        shopDone = true;
        A('winDark', Box(winW * 1.55, 1.95, 0.07, wx, 1.95, 0.2));
        A('trim', Box(0.06, 1.95, 0.06, wx, 1.95, 0.245));
        A('trim', Box(winW * 1.55, 0.06, 0.06, wx, 2.3, 0.245));
        A('trim', Box(winW * 1.55 + 0.3, 0.14, 0.32, wx, 0.92, 0.23));
        A('trim', Box(winW * 1.55 + 0.24, 0.12, 0.24, wx, 2.96, 0.17));
        A(opt.awning || 'awningRed', Box(winW * 1.7, 0.07, 1.4), M(wx, 3.18, 0.72, 0.33, 0, 0));
      } else if (r() < 0.55) {
        A('winDark', Box(winW * 0.92, 1.3, 0.07, wx, 1.92, 0.2));
        A('trim', Box(winW * 1.08, 0.13, 0.3, wx, 1.22, 0.23));
        A('trim', Box(winW * 1.02, 0.12, 0.22, wx, 2.6, 0.17));
      }
    }
    // roof
    const ov = 0.42;
    const roofType = opt.roofType || (r() < 0.58 ? 'gable' : 'eaves');
    let ridgeY, rise;
    if (roofType === 'gable') {
      rise = width * 0.42 + 0.55; ridgeY = H + rise;
      const half = width / 2 + ov, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
      for (const sx of [-1, 1]) A('roof', Box(slope + 0.15, 0.22, depth + ov * 2), M(sx * half / 2, H + rise / 2, -depth / 2, 0, 0, -sx * ang));
      A(wallB, gableGeo(width + 0.1, rise, 0.26), M(0, H, -0.13));
      A(wallB, gableGeo(width + 0.1, rise, 0.26), M(0, H, -depth - 0.13));
      // oculus in the gable
      A('dark', new THREE.CircleGeometry(0.42, 16), M(0, H + rise * 0.4, 0.145));
      A('trim', torusGeo(0.47, 0.07, 6, 18), M(0, H + rise * 0.4, 0.15));
      A('trim', Box(width + 0.3, 0.16, 0.34, 0, H + 0.02, 0.08));
    } else {
      rise = depth * 0.36 + 0.5; ridgeY = H + rise;
      const half = depth / 2 + ov, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
      A('roof', Box(width + ov * 2, 0.22, slope + 0.15), M(0, H + rise / 2, -depth / 4 + ov / 2, ang, 0, 0));
      A('roof', Box(width + ov * 2, 0.22, slope + 0.15), M(0, H + rise / 2, -depth * 3 / 4 - ov / 2, -ang, 0, 0));
      A(wallB, gableGeo(depth + 0.1, rise, 0.26), M(-width / 2 - 0.13, H, -depth / 2, 0, -Math.PI / 2, 0));
      A(wallB, gableGeo(depth + 0.1, rise, 0.26), M(width / 2 + 0.13, H, -depth / 2, 0, Math.PI / 2, 0));
      // dormer on the street slope
      if (width > 8.2 && opt.dormer !== false) {
        const dx = (r() - 0.5) * width * 0.35, dz = 0.45;
        const dy = H + rise * 0.46;
        A(wallB, Box(1.45, 1.35, 1.8, dx, dy + 0.55, dz - 0.2));
        A('winDark', Box(0.82, 0.95, 0.07, dx, dy + 0.55, dz + 0.72));
        A('trim', Box(1.0, 0.1, 0.2, dx, dy + 0.02, dz + 0.74));
        A('trim', Box(1.56, 0.12, 1.95, dx, dy + 1.26, dz - 0.2));
        for (const sx of [-1, 1]) A('roof', Box(1.05, 0.12, 2.0), M(dx + sx * 0.42, dy + 1.5, dz - 0.2, 0, 0, -sx * 0.62));
      }
    }
    // chimney
    const chx = (r() - 0.5) * width * 0.5, chz = -depth * (0.32 + r() * 0.3);
    const chTop = ridgeY + 0.55;
    A('stoneHouse', Box(0.95, chTop - (H + 0.2), 0.95, chx, (chTop + H + 0.2) / 2, chz));
    A('trim', Box(1.14, 0.16, 1.14, chx, chTop + 0.08, chz));
    A('terracotta', cylGeo(0.17, 0.21, 0.5, 8, chx - 0.23, chTop + 0.4, chz));
    A('terracotta', cylGeo(0.17, 0.21, 0.5, 8, chx + 0.23, chTop + 0.4, chz));
    housesBuilt++;
    return { H, ridgeY };
  }

  /* ---------------- houses ---------------- */
  // boulevard south stretch
  for (const s of [-1, 1]) {
    const r = makeRng(s > 0 ? 5101 : 5202);
    const fx = s * 15.6;
    let z = 253.5;
    while (z < 297) {
      const w = 9.2 + r() * 3.6;
      if (z + w > 298.5) break;
      const d = 8.6 + r() * 2.0;
      addHouse(fx + s * d / 2, z + w / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, w, d, {
        rng: r, shop: r() < 0.35, awning: s > 0 ? 'awningRed' : 'awningBlue', floors: 2 + (r() < 0.5 ? 1 : 0), lit: 0.3,
      });
      z += w + (r() < 0.2 ? 0.0 : 0.25);
    }
  }
  // east-west street (z = 290): rows on both sides, leaving the boulevard & hall & forecourt clear
  for (const [zFront, yaw] of [[284.4, 0], [295.6, Math.PI]]) {
    for (const [xa, xb] of (yaw === 0 ? [[-119, -31], [31, 131]] : [[-119, -94], [-39, -31], [-29, 29], [31, 120]])) {
      const r = makeRng(6000 + (yaw === 0 ? 11 : 23) + Math.round(xa));
      let x = xa;
      while (x < xb) {
        const w = 9.4 + r() * 3.8;
        if (x + w > xb) break;
        const d = 8.6 + r() * 2.0;
        if (yaw === 0) addHouse(x + w / 2, zFront - d / 2, 0, w, d, { rng: r, shop: r() < 0.28, awning: 'awningRed', floors: 2 + (r() < 0.45 ? 1 : 0) });
        else addHouse(x + w / 2, zFront + d / 2, Math.PI, w, d, { rng: r, shop: r() < 0.28, awning: 'awningBlue', floors: 2 + (r() < 0.45 ? 1 : 0) });
        x += w + (r() < 0.18 ? 0.0 : 0.2);
      }
    }
  }
  // houses behind the Beffroi (facing south toward the square)
  {
    const r = makeRng(7007);
    for (const xc of [-52, -32, 32, 52]) {
      addHouse(xc, 392, Math.PI, 13.4, 8.2, { rng: r, roofType: 'eaves', floors: 2, wall: r() < 0.5 ? 'wallCream' : 'wallGrey' });
    }
  }
  // a few houses along the north gate street ends (west & east of the gate)
  for (const sx of [-1, 1]) {
    const r = makeRng(7100 + sx);
    let x = sx * 30;
    while (Math.abs(x) < 110) {
      const w = 10 + r() * 3;
      const xc = x + sx * w / 2;
      addHouse(xc, 394, Math.PI, w, 8.4, { rng: r, roofType: 'gable', floors: 2 });
      x += sx * (w + 0.3);
    }
  }

  /* ---------------- Place du Beffroi: fountain, benches, trees, lamps ---------------- */
  {
    const fx = 0, fz = 342;
    ctx.add('trim', new THREE.CylinderGeometry(7.0, 7.55, 1.0, 28), M(fx, GY + 0.5, fz));
    ctx.add('trim', torusGeo(7.12, 0.3, 8, 44), M(fx, GY + 1.0, fz, Math.PI / 2, 0, 0));
    ctx.add('trim', torusGeo(6.35, 0.2, 6, 40), M(fx, GY + 0.9, fz, Math.PI / 2, 0, 0));
    ctx.add('waterBlue', new THREE.CircleGeometry(6.62, 40), M(fx, GY + 0.9, fz, -Math.PI / 2, 0, 0));
    ctx.add('trim', cylGeo(1.2, 1.95, 2.3, 14), M(fx, GY + 1.55, fz));
    ctx.add('trim', new THREE.CylinderGeometry(3.05, 1.15, 0.55, 18), M(fx, GY + 2.82, fz));
    ctx.add('trim', torusGeo(2.95, 0.14, 6, 28), M(fx, GY + 3.08, fz, Math.PI / 2, 0, 0));
    ctx.add('waterBlue', new THREE.CircleGeometry(2.72, 26), M(fx, GY + 3.11, fz, -Math.PI / 2, 0, 0));
    ctx.add('trim', cylGeo(0.5, 0.85, 2.5, 10), M(fx, GY + 4.25, fz));
    ctx.add('trim', new THREE.CylinderGeometry(1.55, 0.52, 0.42, 16), M(fx, GY + 5.62, fz));
    ctx.add('trim', torusGeo(1.45, 0.1, 6, 22), M(fx, GY + 5.84, fz, Math.PI / 2, 0, 0));
    ctx.add('waterBlue', new THREE.CircleGeometry(1.3, 20), M(fx, GY + 5.86, fz, -Math.PI / 2, 0, 0));
    ctx.add('gold', sphereGeo(0.42, fx, GY + 6.35, fz, 14, 10));
    ctx.add('gold', coneGeo(0.16, 1.7, 8, fx, GY + 7.4, fz));
    ctx.add('gold', sphereGeo(0.16, fx, GY + 8.32, fz, 10, 8));
    // water jets & spouts around the middle tier
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const px = fx + Math.cos(a) * 2.45, pz = fz + Math.sin(a) * 2.45;
      ctx.add('waterBlue', cylGeo(0.045, 0.075, 2.0, 6), M(px, GY + 4.1, pz));
      ctx.add('trim', coneGeo(0.24, 0.42, 5), M(fx + Math.cos(a) * 2.2, GY + 3.15, fz + Math.sin(a) * 2.2, Math.PI, 0, 0));
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const px = fx + Math.cos(a) * 3.05, pz = fz + Math.sin(a) * 3.05;
      ctx.add('waterBlue', cylGeo(0.035, 0.06, 1.9, 6), M(px, GY + 2.1, pz));
    }
    // stone benches around the place
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      if (Math.abs(Math.sin(a) - (-1)) < 0.35 && Math.cos(a) > -0.3 && Math.cos(a) < 0.3) continue;
      const bx = Math.cos(a) * 31, bz = 342 + Math.sin(a) * 31;
      const yaw = -a + Math.PI / 2;
      ctx.add('trim', Box(2.9, 0.18, 0.85, 0, 0, 0), M(bx, GY + 0.62, bz, 0, yaw, 0));
      for (const s of [-1, 1]) ctx.add('trim', Box(0.3, 0.55, 0.72, 0, 0, 0), M(bx + Math.cos(a) * 1.05 * s, GY + 0.3, bz + Math.sin(a) * 1.05 * s, 0, yaw, 0));
    }
    // statue pedestal & gilded fleur-de-lis on the west side of the square
    ctx.add('trim', Box(2.6, 1.2, 2.6, -21, GY + 0.6, 342));
    ctx.add('trim', Box(2.0, 3.2, 2.0, -21, GY + 2.8, 342));
    ctx.add('trim', Box(2.4, 0.28, 2.4, -21, GY + 4.5, 342));
    ctx.add('gold', sphereGeo(0.55, -21, GY + 5.15, 342, 14, 10));
    ctx.add('gold', coneGeo(0.2, 2.2, 8, -21, GY + 6.55, 342));
    for (const s of [-1, 1]) ctx.add('gold', torusGeo(0.42, 0.12, 6, 18), M(-21 + s * 0.72, GY + 5.55, 342, 0, 0, s * 0.9));
  }

  /* ---------------- trees, lamps & planters ---------------- */
  // boulevard
  for (const z of [261, 272, 283, 294]) for (const s of [-1, 1]) addTree(s * 11.9, z, 0.86, 0, z + s * 3.1);
  // square ring
  for (const deg of [15, 45, 75, 105, 135, 165, 205, 235, 305, 335]) {
    const a = (deg * Math.PI) / 180;
    addTree(Math.cos(a) * 34.2, 342 + Math.sin(a) * 34.2, 0.8, 0, deg * 0.37);
  }
  // halles cypresses
  for (const [x, z] of [[-97, 302], [-35, 302], [-97, 335], [-35, 335]]) addTree(x, z, 0.85, 1, x + z);
  // forecourt + abbey precinct
  for (const [x, z, sc] of [[37.2, 309, 0.8], [37.2, 344.5, 0.8], [66, 371, 1.0], [91, 371, 1.0], [112, 318, 0.9], [112, 336, 0.9]]) addTree(x, z, sc, 0, x * 0.13 + z * 0.07);
  // north wall walk
  for (const [x, z] of [[-70, 397], [-45, 397], [45, 397], [70, 397], [100, 397]]) addTree(x, z, 1.05, 0, x + 7);
  // riverside near the mill
  for (const [x, z] of [[132, 126], [92, 122], [78, 126], [-6, 126]]) addTree(x, z, 0.9, 1, x * 0.3);
  // windmill plateau rim
  for (const [x, z] of [[92, 431], [174, 446], [100, 480], [166, 482]]) addTree(x, z, 1.05, 0, x * 0.3 + z * 0.1);
  // east-west street trees
  for (const x of [-108, -86, -64, 62, 84, 108]) { if (Math.abs(x) < 40) continue; addTree(x, 281.6, 0.78, 0, x * 1.7); addTree(x, 298.4, 0.78, 1, x * 2.1); }
  // lamps
  for (const z of [257, 270, 283, 296]) { addLampPost(-13.6, z); addLampPost(13.6, z); }
  for (const deg of [20, 70, 110, 160, 200, 250, 290, 340]) {
    const a = deg * Math.PI / 180; addLampPost(Math.cos(a) * 36.2, 342 + Math.sin(a) * 36.2, 5.2);
  }
  for (const [x, z] of [[-31, 296.6], [31, 296.6], [38.4, 320], [38.4, 332], [-31.5, 339], [31.5, 339], [-22, 395], [22, 395], [128, 318], [-116, 318]]) addLampPost(x, z);
  lampPoints.push([0, GY + 7.5, 342], [-30, GY + 6.5, 318], [40, GY + 6.0, 326], [0, GY + 6.0, 398], [0, GY + 6.0, 290]);

  /* ---------------- boats on the river ---------------- */
  for (const [x, z, yaw, len, sd] of [[-84, 146.5, 0.35, 8.2, 1], [-48, 151.5, -0.25, 7.4, 2], [34, 141.5, 0.12, 8.6, 3], [60, 152.5, -0.5, 7.6, 4], [162, 141.5, 0.28, 8.0, 5], [-120, 152, 0.5, 7.2, 6], [146, 152.5, -0.3, 8.0, 7]]) addBoat(x, z, yaw, len, sd);

  /* ---------------- city enceinte (curtain walls + towers + north gate) ---------------- */
  const WH = 10.6, WT = 2.6;
  const curtainX = (x1, x2, z) => {
    const len = x2 - x1, cxw = (x1 + x2) / 2;
    ctx.add('ashlar', Box(len, WH, WT, cxw, GY + WH / 2, z));
    ctx.add('trim', Box(len + 0.1, 0.34, WT + 0.55, cxw, GY + WH + 0.12, z));
    ctx.add('trim', Box(len + 0.05, 0.22, WT + 0.32, cxw, GY + WH * 0.66, z));
    ctx.add('trim', Box(len + 0.5, 0.7, WT + 0.5, cxw, GY + 0.35, z));
    for (let x = x1 + 1.2; x < x2 - 0.6; x += 2.3) {
      ctx.add('ashlar', Box(1.25, 0.95, WT * 0.62, x, GY + WH + 0.76, z));
    }
    for (let x = x1 + 5; x < x2 - 3; x += 15) {
      ctx.add('dark', Box(0.3, 1.3, 0.14), M(x, GY + WH * 0.45, z + WT / 2 + 0.01));
      ctx.add('dark', Box(0.3, 1.3, 0.14), M(x, GY + WH * 0.45, z - WT / 2 - 0.01));
    }
  };
  const curtainZ = (x, z1, z2) => {
    const len = z2 - z1, czw = (z1 + z2) / 2;
    ctx.add('ashlar', Box(WT, WH, len, x, GY + WH / 2, czw));
    ctx.add('trim', Box(WT + 0.55, 0.34, len + 0.1, x, GY + WH + 0.12, czw));
    ctx.add('trim', Box(WT + 0.32, 0.22, len + 0.05, x, GY + WH * 0.66, czw));
    ctx.add('trim', Box(WT + 0.5, 0.7, len + 0.5, x, GY + 0.35, czw));
    for (let z = z1 + 1.2; z < z2 - 0.6; z += 2.3) {
      ctx.add('ashlar', Box(WT * 0.62, 0.95, 1.25, x, GY + WH + 0.76, z));
    }
    for (let z = z1 + 5; z < z2 - 3; z += 15) {
      ctx.add('dark', Box(0.14, 1.3, 0.3), M(x + WT / 2 + 0.01, GY + WH * 0.45, z));
      ctx.add('dark', Box(0.14, 1.3, 0.3), M(x - WT / 2 - 0.01, GY + WH * 0.45, z));
    }
  };
  const SW = { x0: -122, x1: 136, z0: 241.8, z1: 404 };
  curtainX(SW.x0, -22, SW.z0);
  curtainX(22, SW.x1, SW.z0);
  curtainZ(SW.x0, SW.z0, SW.z1);
  curtainZ(SW.x1, SW.z0, SW.z1);
  curtainX(SW.x0, -15, SW.z1);
  curtainX(15, SW.x1, SW.z1);
  const towers = [];
  const towerAt = (x, z, r, h, rh, opt) => { towers.push(buildRoundTower(ctx, x, z, r, h, rh, opt)); };
  towerAt(SW.x0, SW.z0, 4.9, 16.5, 8.8);
  towerAt(SW.x1, SW.z0, 4.9, 16.5, 8.8);
  towerAt(SW.x0, SW.z1, 4.9, 16.5, 8.8);
  towerAt(SW.x1, SW.z1, 4.9, 16.5, 8.8);
  towerAt(SW.x0, 323, 4.2, 13.5, 7.4);
  towerAt(SW.x1, 323, 4.2, 13.5, 7.4);
  towerAt(-27, SW.z0, 4.4, 14.2, 7.8);
  towerAt(27, SW.z0, 4.4, 14.2, 7.8);
  towerAt(-62, SW.z1, 4.2, 13.2, 7.2);
  towerAt(62, SW.z1, 4.2, 13.2, 7.2);

  /* ---------------- rolling meadow mounds beyond the walls + windmill knoll ---------------- */
  const moundMat = grassMat || std({ color: 0x74815d, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.03 });
  const addMound = (mx, mz, rx, rz, h, seed = 1) => {
    const g = new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const n = 1 + 0.1 * Math.sin(px * 4.1 + seed) * Math.cos(pz * 3.7 + seed * 1.3) + 0.05 * Math.sin(px * 9 + pz * 7 + seed);
      p.setXYZ(i, px * rx * n, Math.pow(py, 1.12) * h * (0.92 + 0.08 * Math.cos(px * 6 + seed)), pz * rz * n);
    }
    g.computeVertexNormals();
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx / 14, uv.getY(i) * rz / 14);
    const m = new THREE.Mesh(g, moundMat);
    m.position.set(mx, GY - 0.1, mz);
    m.receiveShadow = true;
    group.add(m);
  };
  for (const [mx, mz, rx, rz, h, sd] of [
    [-200, 482, 120, 62, 26, 1], [-30, 520, 125, 66, 22, 2], [135, 530, 130, 75, 30, 3], [300, 460, 110, 85, 22, 4],
    [-275, 320, 75, 110, 16, 5], [290, 310, 75, 110, 14, 6], [-235, 60, 70, 60, 10, 7], [240, 55, 70, 60, 10, 8],
    [-270, 250, 55, 70, 13, 9], [285, 230, 55, 70, 12, 10],
  ]) addMound(mx, mz, rx, rz, h, sd);
  /* flat-topped knoll for the heritage windmill (Blender-built Opus VIII piece) */
  {
    const mx = 130, mz = 440, r0 = 18, R = 38, h = 5.3, NR = 28, NS = 96;
    const pos = [], idx = [], uvs = [];
    for (let i = 0; i <= NR; i++) {
      const rr = R * (i / NR);
      const t = rr > r0 ? Math.min(1, (rr - r0) / (R - r0)) : 0;
      for (let j = 0; j <= NS; j++) {
        const phi = (j / NS) * Math.PI * 2;
        let k = rr > r0 ? 0.5 * (1 + Math.cos(Math.PI * t)) : 1;
        const wob = rr > r0 ? 1 + 0.05 * Math.sin(phi * 5 + 11) * Math.sin(phi * 3 + 19) * t : 1;
        const x = Math.cos(phi) * rr * wob, z = Math.sin(phi) * rr * wob;
        const y = h * k * (rr > r0 ? 0.97 + 0.03 * Math.cos(phi * 4 + 11) : 1);
        pos.push(x, y, z); uvs.push(x / 14, z / 14);
      }
    }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j, b = (i + 1) * (NS + 1) + j, c = b + 1, d = a + 1;
      idx.push(a, d, b, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, moundMat);
    m.position.set(mx, GY - 0.1, mz); m.receiveShadow = true; group.add(m);
  }

  /* ---------------- townsfolk of the new quarter ---------------- */
  {
    const rp = makeRng(8088);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + rp() * 0.4, rr = 9.4 + rp() * 5.4;
      addPerson(Math.cos(a) * rr, 342 + Math.sin(a) * rr, -a + Math.PI / 2 + (rp() - 0.5) * 0.8, rp);
    }
    for (const [px, pz, yw] of [
      [-39.5, 307.5, -Math.PI / 2], [-39.5, 311.2, -Math.PI / 2], [-38.8, 324.5, 0], [-36.2, 326, Math.PI], [-36.4, 320, 0.4],
      [37.5, 321.5, Math.PI / 2], [37.2, 331, -Math.PI / 2], [44, 320, 0.2], [-8, 270, 0.3], [8, 278, Math.PI - 0.2],
      [-6.5, 288, 0.1], [7.5, 294, Math.PI + 0.2], [60, 289, 0.6], [-70, 289.5, -0.6], [100, 397, 0.9], [20, 289.8, 2.4],
      [-24, 318, 0.8], [26, 343, 2.2], [12, 361, 1.3], [-12, 360, -1.3],
    ]) addPerson(px, pz, yw, rp);
    for (const [px, pz, yw] of [[108, 131.5, 0.3], [80, 131.2, 2.6], [124, 131.8, -0.2]]) addPerson(px, pz, yw, rp);
  }

  /* ---------------- the landmarks ---------------- */
  const landmarks = [];
  landmarks.push(buildBeffroi(ctx, { addBannerPole }, 0, 381));
  landmarks.push(buildHalles(ctx, { group, glassRoofMat, addBannerPole, materials }, -66, 318));
  landmarks.push(buildAbbey(ctx, { addTree, addHouse, rng: makeRng }, 48, 326));
  landmarks.push(buildWatermill(ctx, { group, materials, animated }, 116, 126.5));
  landmarks.push(buildNorthGate(ctx, { addBannerPole }, 404));
  // The windmill itself is the Blender-built "windmill_1574" (loaded from GLB in main.js)
  landmarks.push({ name: 'Moulin à vent', x: 132, z: 437, height: 30.5, view: 'windmill' });
  landmarks.push({ name: 'Remparts & tours', x: SW.x0, z: 323, height: 27, view: 'aerial', hidden: true });

  /* ---------------- finalize merged meshes ---------------- */
  const meshes = [];
  let triCount = 0, vertCount = 0;
  for (const name of Object.keys(buckets)) {
    const b = buckets[name];
    if (!b.items.length) continue;
    const mesh = b.build(defs[name].mat);
    mesh.name = 'Quartier_' + name;
    mesh.userData.mat = defs[name].mat;
    group.add(mesh);
    meshes.push(mesh);
    vertCount += mesh.geometry.attributes.position.count;
    triCount += mesh.geometry.attributes.position.count / 3;
  }
  const stats = {
    triangles: Math.round(triCount), vertices: Math.round(vertCount), parts: partsCount,
    houses: housesBuilt, meshes: meshes.length, towers: towers.length + 2,
  };
  return {
    group, stats, landmarks, animated, lampPoints, meshes,
    update(t, dt) { for (const fn of animated) fn(t, dt); },
    addHouse, addTree, addLampPost, addBannerPole,
  };
}
