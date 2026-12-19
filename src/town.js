import * as THREE from 'three';
import {
  M, mul, Bucket, boxGeo, cylGeo, coneGeo, sphereGeo, torusGeo, pointedHole, archRingGeo,
} from './utils.js';
import { addStatue } from './parts.js';
import {
  makeRoadTexture, makeWaterTextures, makeStripeTexture, makeBannerTexture,
} from './textures.js';

/* ================================================================== */
/*  Town scene: ring of houses, market square, fountain, river & bridge */
/* ================================================================== */

const GY = -0.34;                   // town ground level
const DEG = Math.PI / 180;
const IDENT = new THREE.Matrix4();

function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const Box = (w, h, d, x = 0, y = 0, z = 0) => boxGeo(w, h, d, x, y, z);
/* box expressed as { geo, matrix } so it can carry a rotation */
const Bx = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => ({ geo: boxGeo(w, h, d), m: M(x, y, z, rx, ry, rz) });

function triGeo(halfW, h) {
  const sh = new THREE.Shape();
  sh.moveTo(-halfW, 0); sh.lineTo(halfW, 0); sh.lineTo(0, h); sh.closePath();
  return new THREE.ShapeGeometry(sh);
}

function roughSphere(r, amp, seed, ws = 14, hs = 10) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = Math.sin(x * 1.9 + seed) * Math.cos(y * 2.3 + seed * 1.7) * Math.sin(z * 2.1 + seed * 0.6)
      + 0.45 * Math.sin(x * 4.7 + seed) * Math.sin(y * 5.1 + seed) * Math.sin(z * 4.3 + seed);
    const k = 1 + n * amp;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export function buildTown(opts) {
  const {
    envGroup, aniso, std, texAshlar, texTrim, texPlaza, texWood,
    M_roof, M_trim, M_iron, M_gold, lampGlowMat, leafMatA,
    makeRoundTree, makeCypress, addLamp, lowPower,
  } = opts;

  const group = new THREE.Group();
  group.name = 'Town';
  envGroup.add(group);

  /* ---------------- materials ---------------- */
  const wetList = [];
  const regWet = (mat, rough, wetRough, env, wetEnv, darken) => { wetList.push({ mat, rough, wetRough, env, wetEnv, darken }); return mat; };
  const wallMat = (color) => regWet(std({
    map: texTrim.map, bumpMap: texTrim.bump, bumpScale: 0.55,
    color, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.18,
  }), 0.96, 0.54, 0.18, 0.42, 0.32);
  const stoneMat = std({
    map: texAshlar.map, bumpMap: texAshlar.bump, bumpScale: 0.85,
    color: 0xe6ddcd, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.2,
  });
  const timberMat = std({ map: texWood.map, color: 0x4c392a, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.12 });
  const doorMat = std({ map: texWood.map, color: 0x6e4a2e, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.15 });
  const terracottaMat = std({ color: 0xa15c3d, roughness: 0.86, envMapIntensity: 0.15 });
  const winLitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.10, 0.125, 0.16) });
  const winDarkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.055, 0.07, 0.095) });
  const jetMat = new THREE.MeshBasicMaterial({ color: 0xdcecf0, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
  const roadTex = makeRoadTexture(aniso);
  const paveMat = std({ map: roadTex, color: 0xe9e2d6, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.15 });

  const stripeTex = {
    canvasRed: makeStripeTexture('#8a2a28', '#e6dac1', 8),
    canvasBlue: makeStripeTexture('#2c4862', '#e6dac1', 8),
    canvasGreen: makeStripeTexture('#3a5440', '#e2d6bc', 8),
  };
  const stripeMat = {};
  for (const k of Object.keys(stripeTex)) {
    stripeMat[k] = std({ map: stripeTex[k], roughness: 0.93, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.1 });
  }
  const bannerMats = [];
  const bannerMat = (base) => {
    const map = makeBannerTexture(base, '#c9a249');
    const m = std({
      map, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.1,
      emissiveMap: map, emissive: new THREE.Color(0.30, 0.30, 0.30),
    });
    bannerMats.push(m);
    return m;
  };
  const cloak = (c) => std({ color: c, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.08 });

  /* ---------------- buckets ---------------- */
  const defs = {
    wallCream: { mat: wallMat(0xeee2cb), uv: 0.2 },
    wallOchre: { mat: wallMat(0xdcb888), uv: 0.2 },
    wallRose: { mat: wallMat(0xd7b19b), uv: 0.2 },
    wallGrey: { mat: wallMat(0xc8c3b7), uv: 0.2 },
    wallStone: { mat: stoneMat, uv: 0.2 },
    roof: { mat: M_roof, uv: 0.34 },
    timber: { mat: timberMat, uv: 0.45 },
    trim: { mat: M_trim, uv: 0.55 },
    gold: { mat: M_gold, project: false },
    door: { mat: doorMat, uv: 0.5 },
    shutterGreen: { mat: std({ color: 0x3a5241, roughness: 0.8, envMapIntensity: 0.1 }), project: false },
    shutterBlue: { mat: std({ color: 0x41566a, roughness: 0.8, envMapIntensity: 0.1 }), project: false },
    shutterRed: { mat: std({ color: 0x76392c, roughness: 0.8, envMapIntensity: 0.1 }), project: false },
    shutterGrey: { mat: std({ color: 0x9c9483, roughness: 0.82, envMapIntensity: 0.1 }), project: false },
    winDark: { mat: winDarkMat, project: false, cast: false, receive: false },
    winLit: { mat: winLitMat, project: false, cast: false, receive: false },
    glow: { mat: lampGlowMat, project: false, cast: false, receive: false },
    iron: { mat: M_iron, project: false },
    terracotta: { mat: terracottaMat, roughness: 0.86, project: false },
    plant: { mat: leafMatA, project: false },
    apple: { mat: std({ color: 0x9a2f26, roughness: 0.62, envMapIntensity: 0.2 }), project: false },
    pumpkin: { mat: std({ color: 0xc2782d, roughness: 0.68, envMapIntensity: 0.2 }), project: false },
    cabbage: { mat: std({ color: 0x6f8a4b, roughness: 0.78, envMapIntensity: 0.15 }), project: false },
    cream: { mat: std({ color: 0xd9c9a5, roughness: 0.8, envMapIntensity: 0.15 }), project: false },
    pave: { mat: paveMat, uv: 0.24, cast: false },
    jet: { mat: jetMat, project: false, cast: false, receive: false },
    bannerBlue: { mat: bannerMat('#1c3158'), project: false, cast: false },
    bannerRed: { mat: bannerMat('#561b22'), project: false, cast: false },
    cloakUmber: { mat: cloak(0x4a3a2d), project: false },
    cloakCharcoal: { mat: cloak(0x2e3037), project: false },
    cloakIndigo: { mat: cloak(0x2b3a54), project: false },
    cloakOchre: { mat: cloak(0x8a6a3c), project: false },
    cloakWine: { mat: cloak(0x5c2a30), project: false },
    cloakMoss: { mat: cloak(0x44503d), project: false },
    cloakCream: { mat: cloak(0xb3a892), project: false },
    legs: { mat: cloak(0x332e2a), project: false },
    skin: { mat: std({ color: 0xc7a184, roughness: 0.78, envMapIntensity: 0.1 }), project: false },
    hat: { mat: cloak(0x2a2521), project: false },
  };
  for (const k of Object.keys(stripeTex)) defs[k] = { mat: stripeMat[k], project: false };
  defs.bannerBlue.cast = false; defs.bannerRed.cast = false;

  const buckets = {};
  for (const [name, d] of Object.entries(defs)) {
    buckets[name] = new Bucket(name, {
      project: d.project !== false,
      uvScale: d.uv ?? 0.25,
      castShadow: d.cast !== false,
      receiveShadow: d.receive !== false,
    });
  }
  let partsCount = 0;
  const tctx = {
    add(bucketName, geo, matrix) {
      const b = buckets[bucketName];
      if (!b) throw new Error('Town: unknown bucket ' + bucketName);
      b.add(geo, matrix || null);
      partsCount++;
    },
  };
  const mkAdd = (base) => (b, item, m) => {
    if (item && item.geo) tctx.add(b, item.geo, m ? mul(base, mul(item.m, m)) : mul(base, item.m));
    else tctx.add(b, item, m ? mul(base, m) : base);
  };
  const I = (g) => M(0, 0, 0);

  /* ================================================================ */
  /*  Ground: town cobbles, avenue, side streets, back lane            */
  /* ================================================================ */
  const cloneTex = (t, rx, ry) => {
    const c = t.clone();
    c.needsUpdate = true;
    c.repeat.set(rx, ry);
    return c;
  };
  const flatPlane = (w, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  regWet(stoneMat, 0.94, 0.5, 0.2, 0.46, 0.34);
  regWet(timberMat, 0.86, 0.42, 0.12, 0.4, 0.3);
  regWet(doorMat, 0.78, 0.36, 0.15, 0.5, 0.3);
  regWet(terracottaMat, 0.86, 0.38, 0.15, 0.5, 0.25);
  regWet(paveMat, 0.92, 0.24, 0.15, 1.0, 0.44);
  for (const k of Object.keys(stripeMat)) regWet(stripeMat[k], 0.93, 0.7, 0.1, 0.2, 0.24);
  for (const m of bannerMats) regWet(m, 0.88, 0.68, 0.1, 0.2, 0.2);
  for (const c of [0x4a3a2d, 0x2e3037, 0x2b3a54, 0x8a6a3c, 0x5c2a30, 0x44503d, 0xb3a892]) { /* cloaks registered below */ }
  const cobbleMat = regWet(std({ map: cloneTex(texPlaza, 46, 46), color: 0xe8e1d5, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.16 }), 0.9, 0.24, 0.16, 1.15, 0.46);
  const townFloor = new THREE.Mesh(new THREE.CircleGeometry(128, 96), cobbleMat);
  townFloor.rotation.x = -Math.PI / 2;
  townFloor.position.y = -0.343;
  townFloor.receiveShadow = true;
  group.add(townFloor);

  // processional avenue (plaza → bridge, bridge → far gate)
  const aveMatA = regWet(std({ map: cloneTex(roadTex, 5, 9), color: 0xe9e2d6, roughness: 0.92, envMapIntensity: 0.15 }), 0.92, 0.22, 0.15, 1.05, 0.44);
  const aveMatB = regWet(std({ map: cloneTex(roadTex, 5, 16), color: 0xe9e2d6, roughness: 0.92, envMapIntensity: 0.15 }), 0.92, 0.22, 0.15, 1.05, 0.44);
  flatPlane(25.6, 42.2, aveMatA, 0, -0.331, 105.1);
  flatPlane(25.6, 78.2, aveMatB, 0, -0.331, 206.9);
  // side streets
  const streetMat = regWet(std({ map: cloneTex(roadTex, 10, 3.6), color: 0xe0d9cd, roughness: 0.92, envMapIntensity: 0.15 }), 0.92, 0.22, 0.15, 1.05, 0.44);
  flatPlane(49, 17.6, streetMat, 108.5, -0.334, 0);
  flatPlane(49, 17.6, streetMat, -108.5, -0.334, 0);
  // back lane
  flatPlane(14, 50, regWet(std({ map: cloneTex(roadTex, 3, 10), color: 0xd9d2c6, roughness: 0.92, envMapIntensity: 0.15 }), 0.92, 0.22, 0.15, 1.05, 0.44), 0, -0.334, -108);

  /* ================================================================ */
  /*  Town houses                                                      */
  /* ================================================================ */
  function addGableAlongZ(add, m, w, depth, roofH, ov) {
    const ang = Math.atan2(roofH, w / 2);
    const len = Math.hypot(w / 2, roofH) + ov;
    for (const s of [-1, 1]) {
      const cx = s * Math.cos(ang) * (len / 2);
      const cy = -Math.sin(ang) * (len / 2);
      add('roof', boxGeo(len, 0.2, depth), mul(m, M(cx, cy, 0, 0, 0, -s * ang)));
    }
  }

  /* ---- arched-window helpers ---- */
  function archGlassGeo(w, h, rise) {
    const sy = h - rise;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, sy);
    sh.absellipse(0, sy, w / 2, rise, 0, Math.PI, false, 0);
    sh.lineTo(-w / 2, 0);
    return new THREE.ShapeGeometry(sh, 10);
  }
  function archPanelGeo(w, h, rise, depth) {
    const sy = h - rise;
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, sy);
    sh.absellipse(0, sy, w / 2, rise, 0, Math.PI, false, 0);
    sh.lineTo(-w / 2, 0);
    return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 10, steps: 1 });
  }
  function archRingShapeGeo(w, h, rise, border, depth) {
    const w2 = w / 2 + border, sy = h - rise;
    const outer = new THREE.Shape();
    outer.moveTo(-w2, -border * 0.45); outer.lineTo(w2, -border * 0.45); outer.lineTo(w2, sy);
    outer.absellipse(0, sy, w2, rise + border, 0, Math.PI, false, 0);
    outer.lineTo(-w2, -border * 0.45);
    const hole = new THREE.Path();
    hole.moveTo(-w / 2, 0); hole.lineTo(-w / 2, sy);
    hole.absellipse(0, sy, w / 2, rise, Math.PI, 0, true, 0);
    hole.lineTo(w / 2, 0);
    hole.closePath();
    outer.holes.push(hole);
    return new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 10, steps: 1 });
  }

  /* ================================================================ */
  /*  Window unit: moulded surround, sill + corbels, hood, shutters    */
  /* ================================================================ */
  function winUnit(add, r, x, sillY, ww, wh, o) {
    const {
      frame = 'trim', shut = null, lit = 'winDark', planter = false,
      z0 = 0, arch = 0, hood = false, shutterAng = 0.1, lite = false,
    } = o;
    const zb = z0 || 0;
    const W = (b, geo, m) => {
      if (zb) add(b, geo, m ? mul(M(0, 0, zb), m) : M(0, 0, zb));
      else add(b, geo, m || null);
    };
    const wood = frame === 'timber';
    const top = sillY + wh, midY = sillY + wh / 2;

    /* glass */
    if (arch > 0) W(lit, archGlassGeo(ww, wh, arch), M(x, sillY, 0.018));
    else W(lit, Box(ww, wh, 0.045, x, midY, 0.022));

    /* glazing bars */
    const straightH = arch > 0 ? wh - arch * 0.72 : wh;
    W('timber', Box(0.055, straightH, 0.05, x, sillY + straightH / 2, 0.05));
    const nt = wh > 1.38 ? 2 : 1;
    for (let k = 1; k <= nt; k++) {
      W('timber', Box(ww, 0.045, 0.045, x, sillY + straightH * (k / (nt + 1)), 0.05));
    }
    if (arch > 0) W('timber', Box(ww, 0.06, 0.05, x, top - arch, 0.05));

    /* jambs: inner frame + outer architrave + bead */
    for (const s of [-1, 1]) {
      const jx = x + s * (ww / 2 + 0.065);
      W(frame, Box(0.13, wh + 0.04, 0.2, jx, midY + 0.02, 0.05));
      W(frame, Box(0.15, wh + 0.14, 0.09, jx + s * 0.135, midY + 0.04, 0.045));
      if (!wood && !lite) W('trim', Box(0.06, wh, 0.1, jx - s * 0.095, midY + 0.02, 0.115));
    }

    /* head */
    if (arch > 0) {
      W(frame, archRingShapeGeo(ww, wh, arch, 0.2, 0.17), M(x, sillY, 0.012));
      W(frame, Box(0.22, 0.3, 0.22, x, top - 0.02, 0.09));                       // keystone
      W('trim', Box(ww + 0.92, 0.13, 0.3, x, top + arch + 0.12, 0.07));           // hood
      for (const s of [-1, 1]) W('trim', Box(0.14, 0.2, 0.26, x + s * (ww / 2 + 0.4), top + arch + 0.02, 0.065));
    } else {
      W(frame, Box(ww + 0.56, 0.2, 0.22, x, top + 0.1, 0.05));
      W(frame, Box(ww + 0.34, 0.09, 0.3, x, top + 0.235, 0.07));
      if (hood && !wood) {
        W('trim', Box(ww + 0.98, 0.13, 0.33, x, top + 0.35, 0.085));
        W('trim', Box(0.2, 0.25, 0.2, x, top + 0.36, 0.115));                      // keystone
        for (const s of [-1, 1]) {
          W('trim', Box(0.17, 0.3, 0.31, x + s * (ww / 2 + 0.4), top + 0.27, 0.085));
          W('trim', Box(0.1, 0.12, 0.27, x + s * (ww / 2 + 0.4), top + 0.1, 0.08));
        }
      }
    }

    /* sill, apron, corbel brackets */
    W(frame, Box(ww + 0.56, 0.13, 0.36, x, sillY - 0.065, 0.085));
    W(frame, Box(ww + 0.32, 0.07, 0.2, x, sillY - 0.17, 0.04));
    for (const s of [-1, 1]) {
      const cx = x + s * (ww / 2 + 0.03);
      W(frame, Box(0.14, 0.15, 0.27, cx, sillY - 0.26, 0.07));
      if (!lite) W(frame, Box(0.09, 0.14, 0.17, cx, sillY - 0.4, 0.04));
    }

    /* shutters */
    if (shut) {
      const sw = ww / 2 + 0.04;
      if (r() < 0.74) {
        for (const s of [-1, 1]) {
          const ang = (shutterAng + r() * 0.09) * (r() < 0.5 ? 1 : 0.72);
          const M0 = M(x + s * (ww / 2 + 0.16), midY, 0.105, 0, s * ang, 0);
          const pc = (dy, dz, rx = 0, dx = 0) => mul(M0, M(s * (sw / 2 + dx), dy, dz, rx, 0, 0));
          W(shut, boxGeo(sw, wh + 0.08, 0.045), pc(0, 0));
          W(shut, boxGeo(sw - 0.1, 0.11, 0.05), pc(wh / 2 - 0.06, 0.025));        // top rail
          W(shut, boxGeo(sw - 0.1, 0.11, 0.05), pc(-wh / 2 + 0.06, 0.025));       // bottom rail
          W(shut, boxGeo(sw - 0.1, 0.08, 0.05), pc(0, 0.025));                    // mid rail
          const ns = lite ? 2 : Math.max(2, Math.round(wh / 0.36));
          for (let k = 1; k < ns; k++) {
            const yy = -wh / 2 + (k / ns) * wh;
            W(shut, boxGeo(sw - 0.14, 0.035, 0.055), pc(yy, 0.03, 0.5));
          }
          for (const hy of [wh * 0.3, -wh * 0.3]) W('iron', boxGeo(0.3, 0.055, 0.03), pc(hy, 0.055, 0, -s * 0.17));
        }
      } else {
        for (const s of [-1, 1]) {
          const px = x + s * (ww / 4 + 0.01);
          W(shut, Box(sw, wh + 0.04, 0.055, px, midY, 0.075));
          for (const yy of [top - 0.06, sillY + 0.06]) W(shut, Box(sw - 0.08, 0.1, 0.06, px, yy, 0.085));
          const ns = Math.floor(wh / 0.17);
          for (let k = 1; k < ns; k++) W(shut, Box(sw - 0.12, 0.028, 0.06, px, sillY + k * 0.17, 0.086));
          W('timber', Box(0.045, wh, 0.07, px, midY, 0.1));
        }
      }
    }

    /* flower box */
    if (planter) {
      W('timber', Box(ww + 0.18, 0.21, 0.28, x, sillY - 0.32, 0.21));
      W('timber', Box(ww + 0.24, 0.05, 0.32, x, sillY - 0.2, 0.21));
      for (const s of [-1, 1]) W('iron', Box(0.04, 0.2, 0.24, x + s * (ww / 2 - 0.1), sillY - 0.44, 0.15));
      const n = lite ? 4 : 6;
      for (let i = 0; i < n; i++) {
        const bx = x - ww / 2 + 0.1 + (i / (n - 1)) * (ww - 0.2) + (r() - 0.5) * 0.05;
        const zz = 0.21 + (r() - 0.5) * 0.11;
        W('plant', new THREE.IcosahedronGeometry(0.1 + r() * 0.045, 0), M(bx, sillY - 0.13, zz));
        if (i % 2 === 0) {
          const k = ['apple', 'pumpkin', 'cream'][(r() * 3) | 0];
          W(k, new THREE.IcosahedronGeometry(0.06 + r() * 0.028, 0), M(bx + (r() - 0.5) * 0.09, sillY - 0.04 + r() * 0.06, zz + 0.02));
        }
        if (i % 3 === 0) W('plant', new THREE.IcosahedronGeometry(0.055, 0), M(bx + 0.05, sillY - 0.27 - r() * 0.12, 0.32));
      }
    }
  }

  /* ================================================================ */
  /*  Door unit: steps, moulded jambs, panelled leaf, ironmongery      */
  /* ================================================================ */
  function doorUnit(add, r, dx, o) {
    const { frame = 'trim', arch = 0, z0 = 0, plaque = false } = o;
    const zb = z0 || 0;
    const W = (b, geo, m) => {
      if (zb) add(b, geo, m ? mul(M(0, 0, zb), m) : M(0, 0, zb));
      else add(b, geo, m || null);
    };
    const dw = 1.16, dh = 2.28;
    /* steps + threshold */
    W('trim', Box(dw + 1.1, 0.19, 0.66, dx, 0.095, 0.24));
    W('trim', Box(dw + 0.86, 0.17, 0.4, dx, 0.255, 0.13));
    W('trim', Box(dw + 0.1, 0.09, 0.5, dx, 0.37, 0.08));

    /* leaf */
    const leafTop = arch > 0 ? dh + arch : dh;
    if (arch > 0) W('door', archPanelGeo(dw, dh + arch, arch, 0.075), M(dx, 0.4, 0.02));
    else W('door', Box(dw, dh, 0.075, dx, 0.4 + dh / 2, 0.055));
    const py0 = 0.4;
    /* planks */
    for (let k = 0; k < 4; k++) {
      const px = dx - dw / 2 + (k + 0.5) * dw / 4;
      const ph = arch > 0 ? dh - 0.1 - (k === 0 || k === 3 ? 0.0 : 0.0) : dh - 0.08;
      W('timber', Box(dw / 4 - 0.035, ph, 0.05, px, py0 + ph / 2 + 0.02, k % 2 ? 0.1 : 0.085));
    }
    /* iron straps, studs, knocker */
    if (arch > 0) {
      W('iron', Box(dw + 0.04, 0.1, 0.03, dx, py0 + 0.5, 0.125));
      W('iron', Box(dw + 0.04, 0.1, 0.03, dx, py0 + 1.45, 0.125));
      W('iron', Box(dw * 0.86, 0.09, 0.03, dx, py0 + dh - 0.12, 0.125));
    } else {
      for (const sy of [0.55, 1.18, 1.85, 2.15]) W('iron', Box(dw + 0.04, 0.095, 0.03, dx, py0 + sy, 0.125));
      for (const s of [-1, 1]) for (const sy of [0.55, 1.18, 1.85]) {
        W('iron', Box(0.09, 0.09, 0.03, dx + s * (dw / 2 - 0.14), py0 + sy, 0.142));
      }
    }
    W('iron', new THREE.TorusGeometry(0.085, 0.022, 5, 12), M(dx - 0.3, py0 + 1.22, 0.13));
    W('iron', sphereGeo(0.04, 0, 0, 0, 6, 5), M(dx - 0.3, py0 + 1.31, 0.135));
    W('iron', Box(0.05, 0.24, 0.05, dx + 0.34, py0 + 1.08, 0.13));             // handle plate
    W('iron', new THREE.TorusGeometry(0.07, 0.018, 5, 10), M(dx + 0.34, py0 + 1.02, 0.16));

    /* jambs */
    for (const s of [-1, 1]) {
      const jx = dx + s * (dw / 2 + 0.1);
      W(frame, Box(0.2, dh, 0.22, jx, 0.4 + dh / 2, 0.055));
      W(frame, Box(0.17, dh + 0.18, 0.1, jx + s * 0.185, 0.4 + dh / 2 + 0.09, 0.045));
      W(frame, Box(0.27, 0.44, 0.3, jx + s * 0.02, 0.6, 0.06));                 // plinth block
      W('trim', Box(0.065, dh, 0.1, jx - s * 0.11, 0.4 + dh / 2, 0.13));
    }
    /* head */
    if (arch > 0) {
      W(frame, archRingShapeGeo(dw, dh + arch, arch, 0.22, 0.18), M(dx, 0.4, 0.02));
      W(frame, Box(0.24, 0.34, 0.24, dx, 0.4 + dh + arch - 0.02, 0.1));
      W('trim', Box(dw + 1.06, 0.14, 0.32, dx, 0.4 + dh + arch + 0.14, 0.075));
      for (const s of [-1, 1]) W('trim', Box(0.15, 0.22, 0.28, dx + s * (dw / 2 + 0.44), 0.4 + dh + arch + 0.03, 0.07));
    } else {
      W(frame, Box(dw + 0.74, 0.24, 0.24, dx, 0.4 + dh + 0.11, 0.05));
      W(frame, Box(dw + 0.98, 0.13, 0.32, dx, 0.4 + dh + 0.3, 0.07));
      W('trim', Box(0.22, 0.3, 0.22, dx, 0.4 + dh + 0.12, 0.1));
      for (const s of [-1, 1]) {
        W(frame, Box(0.14, 0.3, 0.28, dx + s * (dw / 2 + 0.38), 0.4 + dh + 0.1, 0.07));
        W(frame, Box(0.1, 0.13, 0.24, dx + s * (dw / 2 + 0.38), 0.4 + dh - 0.08, 0.06));
      }
    }
    /* carved tablet above the door */
    if (plaque && arch === 0) {
      W('trim', Box(0.92, 0.4, 0.11, dx, 0.4 + dh + 0.66, 0.045));
      W('trim', Box(0.78, 0.27, 0.05, dx, 0.4 + dh + 0.66, 0.1));
      W('gold', Box(0.5, 0.055, 0.04, dx, 0.4 + dh + 0.69, 0.125));
      W('gold', Box(0.32, 0.045, 0.04, dx, 0.4 + dh + 0.62, 0.125));
    }
    /* wall lantern on scrolled bracket */
    const lx = dx + (dx > 0 ? -1 : 1) * 0.0 + (1.02 + dw / 2) * (r() < 0.5 ? 1 : -1);
    W('iron', Box(0.045, 0.045, 0.52, lx, 2.86, 0.26));
    W('iron', Box(0.04, 0.42, 0.04, lx, 2.68, 0.1));
    W('iron', new THREE.TorusGeometry(0.075, 0.022, 5, 10), M(lx, 2.72, 0.3));
    W('glow', Box(0.17, 0.26, 0.17, lx, 2.58, 0.46));
    W('iron', Box(0.22, 0.04, 0.22, lx, 2.73, 0.46));
    W('iron', Box(0.15, 0.05, 0.15, lx, 2.44, 0.46));
    for (const q of [-1, 1]) {
      W('iron', Box(0.028, 0.27, 0.028, lx + q * 0.088, 2.58, 0.548));
      W('iron', Box(0.19, 0.028, 0.028, lx, 2.58 + q * 0.065, 0.548));
    }
    W('iron', coneGeo(0.14, 0.12, 4), M(lx, 2.8, 0.46, 0, Math.PI / 4, 0));
  }

  /* ================================================================ */
  /*  Dormer (gabled, with cheeks, bargeboards, finial)                */
  /* ================================================================ */
  function addDormer(add, xd, yB, zF, wall, frame, lit, r) {
    const bw = 1.1, bh = 1.26, bd = 1.9;
    add(wall, Box(bw, bh, bd, xd, yB + bh / 2, zF - bd / 2));
    winUnit(add, r, xd, yB + 0.36, 0.56, 0.82, { frame, shut: null, lit: r() < lit ? 'winLit' : 'winDark', z0: zF });
    /* cheeks */
    for (const s of [-1, 1]) add(wall, triGeo(bd / 2, 0.52), M(xd + s * (bw / 2 - 0.004), yB + bh, zF - bd / 2, 0, s * Math.PI / 2, 0));
    /* roof */
    addGableAlongZ(add, M(xd, yB + bh + 0.52, zF - bd / 2), bw + 0.08, bd + 0.24, 0.52, 0.24);
    add('roof', Box(0.2, 0.13, bd + 0.3, xd, yB + bh + 0.56, zF - bd / 2));
    add('roof', cylGeo(0.06, 0.06, bd + 0.26, 6, 0, 0, 0), M(xd, yB + bh + 0.63, zF - bd / 2, Math.PI / 2, 0, 0));
    const bA = Math.atan2(0.52, 0.63), bL = Math.hypot(0.63, 0.52) + 0.24;
    for (const s of [-1, 1]) {
      const cx = xd + s * Math.cos(bA) * bL / 2, cy = yB + bh + 0.52 - Math.sin(bA) * bL / 2 + 0.04;
      add('trim', Bx(bL, 0.14, 0.08, cx, cy, zF + 0.055, 0, 0, -s * bA));
      add('trim', Bx(bL * 0.4, 0.1, 0.08, xd + s * Math.cos(bA) * bL * 0.2, yB + bh + 0.52 - Math.sin(bA) * bL * 0.2 + 0.05, zF - bd + 0.02, 0, 0, -s * bA));
    }
    add('trim', Box(0.13, 0.2, 0.13, xd, yB + bh + 0.52 + 0.36, zF + 0.02));
    add('gold', sphereGeo(0.06, 0, 0, 0, 7, 5), M(xd, yB + bh + 0.52 + 0.51, zF + 0.02));
  }

  /* ================================================================ */
  /*  Oriel (jettied bay window) on upper floor                        */
  /* ================================================================ */
  function addOriel(add, r, xc, y0, wall, frame) {
    const bw = 1.32, bh = 1.92, bd = 0.62;
    add(wall, Box(bw, bh, bd + 0.04, xc, y0 + bh / 2 + 0.22, bd / 2 - 0.02));
    add('trim', Box(bw + 0.16, 0.13, bd + 0.14, xc, y0 + 0.24, bd / 2));
    add('trim', Box(bw + 0.1, 0.1, bd + 0.08, xc, y0 + 0.22 + bh + 0.02, bd / 2));
    for (const s of [-1, 1]) {
      add('trim', Box(0.2, 0.3, bd - 0.02, xc + s * (bw / 2 - 0.14), y0 + 0.08, (bd - 0.02) / 2));
      add('trim', Box(0.16, 0.26, bd - 0.22, xc + s * (bw / 2 - 0.14), y0 - 0.18, (bd - 0.22) / 2));
    }
    winUnit(add, r, xc, y0 + 0.64, 0.76, 1.28, { frame, shut: null, lit: 'winDark', z0: bd + 0.02 });
    for (const s of [-1, 1]) {
      add('winDark', Box(0.045, 1.16, 0.3, xc + s * (bw / 2 + 0.012), y0 + 1.28, bd * 0.52));
      add('timber', Box(0.05, 1.16, 0.045, xc + s * (bw / 2 + 0.03), y0 + 1.28, bd * 0.52));
    }
    const ry0 = y0 + 0.22 + bh + 0.06;
    add('roof', Bx(bw + 0.4, 0.1, bd + 0.5, xc, ry0 + 0.12, bd / 2 + 0.1, 0.36, 0, 0));
    add('trim', Box(bw + 0.44, 0.09, 0.13, xc, ry0 - 0.01, bd + 0.3));
  }

  /* ================================================================ */
  /*  Town house facade + roof                                         */
  /* ================================================================ */
  function addHouse(base, c) {
    const add = mkAdd(base);
    const { w, d, floors, roofH, roofType, wall, groundWall, timber, shutters, shop, awning, lit, r } = c;
    const nF = floors.length;
    const H = floors.reduce((s, v) => s + v, 0);
    const fps = []; let yy = 0;
    for (let i = 0; i < nF; i++) { fps.push(yy); yy += floors[i]; }
    const jet = [0];
    for (let i = 1; i < nF; i++) jet.push(timber ? Math.min(0.6, jet[i - 1] + 0.24) : 0);
    const J = jet[nF - 1];
    const nb = Math.max(2, Math.round(w / 2.75));
    const bayW = w / nb;
    const bx = []; for (let i = 0; i < nb; i++) bx.push(-w / 2 + (i + 0.5) * bayW);
    const frame = timber ? 'timber' : 'trim';

    /* ---- storey shells (timber upper floors jetty forward) ---- */
    for (let i = 0; i < nF; i++) {
      const mk = (i === 0 && groundWall && groundWall !== wall) ? groundWall : wall;
      add(mk, Box(w, floors[i], d + jet[i], 0, fps[i] + floors[i] / 2, (jet[i] - d) / 2));
    }

    /* ---- moulded plinth (wraps the whole footprint) ---- */
    add('trim', Box(w + 0.32, 0.26, d + 0.32, 0, 0.13, -d / 2));
    add('trim', Box(w + 0.18, 0.46, d + 0.18, 0, 0.49, -d / 2));
    add('trim', Box(w + 0.26, 0.12, d + 0.26, 0, 0.78, -d / 2));

    /* ---- floor bands: bressummer + joists (timber) / string course (stone) ---- */
    for (let i = 1; i < nF; i++) {
      if (timber) {
        const zf = jet[i - 1];
        add('timber', Box(w + 0.22, 0.24, 0.38, 0, fps[i] - 0.02, zf + 0.02));
        add('timber', Box(w + 0.4, 0.12, 0.5, 0, fps[i] + 0.13, zf + 0.02));
        const nj = Math.max(3, Math.round(w / 0.6));
        for (let k = 0; k < nj; k++) {
          const jx = -w / 2 + 0.32 + (k / (nj - 1)) * (w - 0.64);
          add('timber', Box(0.14, 0.17, 0.26, jx, fps[i] - 0.2, zf + 0.08));
        }
        for (const s of [-1, 1]) {
          add('timber', Bx(0.14, 0.62, 0.16, s * (w / 2 - 0.3), fps[i] - 0.36, zf + 0.09, 0, 0, s * 0.75));
          add('timber', Box(0.22, 0.2, 0.22, s * (w / 2 - 0.17), fps[i] - 0.2, zf + 0.08));
        }
      } else {
        add('trim', Box(w + 0.14, 0.11, 0.2, 0, fps[i] - 0.06, 0.02));
        add('trim', Box(w + 0.32, 0.16, 0.36, 0, fps[i] + 0.07, 0.05));
        add('trim', Box(w + 0.24, 0.08, 0.26, 0, fps[i] - 0.17, 0.02));
      }
    }

    /* ---- eaves cornice ---- */
    if (timber) {
      add('timber', Box(w + 0.32, 0.22, 0.42, 0, H - 0.12, J + 0.02));
      add('trim', Box(w + 0.52, 0.1, 0.52, 0, H - 0.01, J + 0.02));
    } else {
      add('trim', Box(w + 0.16, 0.28, 0.16, 0, H - 0.32, 0.01));
      const nd = Math.max(4, Math.floor((w - 0.4) / 0.42));
      for (let k = 0; k < nd; k++) {
        const dx = -w / 2 + 0.32 + (k + 0.5) * (w - 0.64) / nd;
        add('trim', Box(0.17, 0.16, 0.2, dx, H - 0.19, 0.09));
      }
      add('trim', Box(w + 0.46, 0.15, 0.48, 0, H - 0.075, 0.05));
      add('trim', Box(w + 0.62, 0.09, 0.62, 0, H + 0.03, 0.06));
    }

    /* ---- quoins (stone) ---- */
    if (!timber) {
      let k = 0;
      for (let qy = 0.82; qy < H - 0.52; qy += 0.46, k++) {
        const qw = k % 2 ? 0.38 : 0.62, qh = 0.4;
        for (const s of [-1, 1]) {
          add('trim', Box(qw, qh, 0.16, s * (w / 2 - qw / 2 + 0.025), qy + qh / 2, -0.005));
          add('trim', Box(0.16, qh, 0.64, s * (w / 2 + 0.005), qy + qh / 2, -0.32));
        }
      }
    }

    /* ---- timber frame ---- */
    if (timber) {
      for (let i = 0; i < nF; i++) {
        const y0 = fps[i], zf = jet[i], tz = zf + 0.022;
        const topY = i === nF - 1 ? H - 0.26 : fps[i + 1] - 0.16;
        if (i === 0) {
          for (const s of [-1, 1]) add('timber', Box(0.17, topY - 0.86, 0.17, s * (w / 2 - 0.085), (topY + 0.86) / 2, tz));
          continue;
        }
        for (let k = 0; k <= nb; k++) {
          let px = -w / 2 + k * bayW;
          px = Math.max(-w / 2 + 0.085, Math.min(w / 2 - 0.085, px));
          add('timber', Box(0.16, topY - y0, 0.16, px, (topY + y0) / 2, tz));
        }
        add('timber', Box(w - 0.06, 0.13, 0.15, 0, y0 + 0.99, tz));
        add('timber', Box(w - 0.06, 0.14, 0.15, 0, topY - 0.07, tz));
        /* braces in the sill band of every bay */
        const yl = y0 + 0.16, yh = y0 + 0.92;
        for (let b = 0; b < nb; b++) {
          const x0 = -w / 2 + b * bayW + 0.1, x1 = x0 + bayW - 0.2;
          const ww_ = x1 - x0, hh_ = yh - yl;
          const len = Math.hypot(ww_, hh_), ang = Math.atan2(hh_, ww_);
          const u = r();
          if (b === 0 || b === nb - 1) {
            const s = b === 0 ? 1 : -1;
            add('timber', Bx(len, 0.125, 0.13, (x0 + x1) / 2, (yl + yh) / 2, tz, 0, 0, s * ang));
          } else if (u < 0.42) {
            add('timber', Bx(len, 0.125, 0.13, (x0 + x1) / 2, (yl + yh) / 2, tz, 0, 0, ang));
            add('timber', Bx(len, 0.125, 0.13, (x0 + x1) / 2, (yl + yh) / 2, tz, 0, 0, -ang));
          } else if (u < 0.8) {
            const hl = Math.hypot(ww_ / 2, hh_), ha = Math.atan2(hh_, ww_ / 2);
            add('timber', Bx(hl, 0.125, 0.13, (x0 + (x0 + x1) / 2) / 2, (yl + yh) / 2, tz, 0, 0, ha));
            add('timber', Bx(hl, 0.125, 0.13, ((x0 + x1) / 2 + x1) / 2, (yl + yh) / 2, tz, 0, 0, -ha));
          }
        }
      }
    }

    /* ---- ground floor ---- */
    const doorBay = nb > 2 ? (r() > 0.5 ? 0 : nb - 1) : 0;
    const dx = bx[doorBay];
    if (shop) {
      const sw = Math.min(w - 3.0, 3.1);
      const sx = 0.45, s0 = sx - sw / 2;
      const cB = awning || 'canvasRed';
      /* stall riser with fielded panels */
      add('timber', Box(sw + 0.34, 0.7, 0.14, sx, 0.57, 0.07));
      for (let k = 0; k < 3; k++) {
        const px = s0 + (k + 0.5) * sw / 3;
        add('timber', Box(sw / 3 - 0.26, 0.44, 0.05, px, 0.57, 0.15));
        add('trim', Box(sw / 3 - 0.15, 0.045, 0.04, px, 0.85, 0.155));
      }
      add('trim', Box(sw + 0.5, 0.12, 0.32, sx, 0.96, 0.09));
      /* glazing + bars */
      add('winLit', Box(sw, 1.6, 0.05, sx, 1.85, 0.025));
      for (let k = 1; k < 4; k++) add('timber', Box(0.055, 1.6, 0.06, s0 + k * sw / 4, 1.85, 0.055));
      add('timber', Box(sw, 0.065, 0.06, sx, 2.34, 0.055));
      add('timber', Box(sw, 0.075, 0.06, sx, 1.3, 0.055));
      /* timber posts, consoles, fascia, cornice */
      for (const s of [-1, 1]) {
        add('timber', Box(0.2, 2.6, 0.24, sx + s * (sw / 2 + 0.13), 1.31, 0.09));
        add('timber', Box(0.13, 0.36, 0.3, sx + s * (sw / 2 + 0.17), 2.74, 0.12));
        add('trim', Box(0.28, 0.2, 0.3, sx + s * (sw / 2 + 0.14), 0.52, 0.09));
      }
      add('timber', Box(sw + 0.64, 0.38, 0.26, sx, 2.93, 0.09));
      add('trim', Box(sw + 0.82, 0.1, 0.36, sx, 3.16, 0.11));
      for (const s of [-1, 1]) add('gold', Box(0.36, 0.1, 0.03, sx + s * sw * 0.27, 2.93, 0.235));
      add('gold', Bx(0.18, 0.18, 0.035, sx, 2.93, 0.235, 0, 0, Math.PI / 4));
      /* awning with scalloped valance */
      const aAng = 0.5, aT = 3.24, zT = 0.44, aLen = 1.72;
      const sA = Math.sin(aAng), cA = Math.cos(aAng);
      const yF = aT - sA * aLen, zF = zT + cA * aLen;
      add(cB, Bx(sw + 0.74, 0.055, aLen, sx, aT - sA * aLen / 2, zT + cA * aLen / 2, aAng, 0, 0));
      add(cB, Box(sw + 0.74, 0.16, 0.045, sx, yF - 0.02, zF + 0.02));
      const nSc = Math.round((sw + 0.74) / 0.23);
      for (let k = 0; k < nSc; k++) {
        const px = s0 - 0.37 + (k + 0.5) * (sw + 0.74) / nSc;
        add(cB, sphereGeo(0.115, 0, 0, 0, 8, 6), M(px, yF - 0.09, zF + 0.02));
      }
      for (const s of [-1, 1]) {
        const ax = sx + s * (sw / 2 + 0.2);
        const dy = yF - 2.55, dz = zF - 0.1, al = Math.hypot(dy, dz);
        add('iron', Bx(0.045, 0.045, al, ax, 2.55 + dy / 2, 0.1 + dz / 2, Math.atan2(-dy, dz), 0, 0));
      }
      /* hanging sign (perpendicular to facade) with scroll bracket */
      const hp = s0 - 0.2;
      add('iron', Box(0.05, 0.05, 1.0, hp, 3.56, 0.48));
      add('iron', Box(0.045, 0.52, 0.045, hp, 3.32, 0.1));
      add('iron', Bx(0.045, 0.045, 0.5, hp, 3.45, 0.26, 0.85, 0, 0));
      add('iron', new THREE.TorusGeometry(0.085, 0.024, 5, 10), M(hp, 3.37, 0.62));
      add('door', Box(0.055, 0.52, 0.72, hp, 3.02, 0.64));
      add('gold', Box(0.075, 0.05, 0.78, hp, 3.29, 0.64));
      add('gold', Box(0.075, 0.05, 0.78, hp, 2.75, 0.64));
      add('gold', Box(0.075, 0.46, 0.06, hp, 3.02, 0.28));
      add('gold', Box(0.075, 0.46, 0.06, hp, 3.02, 1.0));
      add('gold', cylGeo(0.13, 0.13, 0.09, 14, 0, 0, 0), M(hp, 3.02, 0.64, 0, 0, Math.PI / 2));
      add('door', cylGeo(0.065, 0.065, 0.105, 10, 0, 0, 0), M(hp, 3.02, 0.64, 0, 0, Math.PI / 2));
    }
    doorUnit(add, r, dx, { frame, arch: (!timber && !shop && r() < 0.42) ? 0.36 : 0, plaque: r() < 0.45 });
    for (let i = 0; i < nb; i++) {
      if (i === doorBay) continue;
      if (shop && Math.abs(bx[i] - 0.45) < 2.2) continue;
      const isArch = !timber && r() < 0.45;
      winUnit(add, r, bx[i], 1.28, 0.95, 1.66, {
        frame, shut: shutters, lit: r() < lit ? 'winLit' : 'winDark',
        planter: r() < 0.14, arch: isArch ? 0.3 : 0, hood: !timber && r() < 0.72,
      });
    }

    /* ---- upper floors ---- */
    for (let i = 1; i < nF; i++) {
      const wh = i === 1 ? 1.7 : 1.52;
      const sy = fps[i] + 1.03;
      const z0 = jet[i];
      for (let j = 0; j < nb; j++) {
        const isArch = !timber && i === 1 && r() < 0.26;
        winUnit(add, r, bx[j], sy, 0.94, wh, {
          frame, shut: shutters, lit: r() < lit ? 'winLit' : 'winDark', planter: r() < 0.2,
          z0, arch: isArch ? 0.3 : 0, hood: !timber && r() < 0.78,
        });
      }
    }

    /* ---- jettied oriel on some eaves-fronted stone houses ---- */
    if (!timber && roofType === 'eaves' && nb >= 3 && r() < 0.42) {
      addOriel(add, r, bx[nb >> 1], fps[1] + 0.06, wall, frame);
    }

    /* ---- rear elevation (same detail kit, rendered in mirrored space) ---- */
    {
      const radd = mkAdd(mul(base, M(0, 0, -d, 0, Math.PI, 0)));
      const q = rng((r() * 1e9) | 0);
      for (let i = 1; i < nF; i++) {
        const whB = i === 1 ? 1.62 : 1.46, syB = fps[i] + 1.05;
        for (let j = 0; j < nb; j++) {
          if (q() < 0.2) continue;
          winUnit(radd, r, -bx[j], syB, 0.92, whB, {
            frame, shut: shutters, lit: q() < lit ? 'winLit' : 'winDark',
            hood: !timber && q() < 0.55,
          });
        }
      }
      for (let j = 0; j < nb; j++) {
        if (q() < 0.4) continue;
        winUnit(radd, r, -bx[j], 1.4, 0.8, 1.3, { frame, lit: q() < lit ? 'winLit' : 'winDark', lite: true });
      }
    }

    /* ---- flank elevations (both side walls) ---- */
    {
      const q = rng(((r() * 1e9) | 0) ^ 0x5a5a);
      const nsw = d >= 8.6 ? 2 : 1;
      const xsS = nsw === 2 ? [-d * 0.21, d * 0.21] : [0];
      for (const s of [-1, 1]) {
        const sideAdd = mkAdd(mul(base, M(s * w / 2, 0, -d / 2, 0, s * Math.PI / 2, 0)));
        for (let i = 0; i < nF; i++) {
          if (i === 0 && q() < 0.4) continue;
          const syS = i === 0 ? 1.3 : fps[i] + 1.08;
          const whS = i === 0 ? 1.46 : 1.4;
          for (const xw of xsS) {
            if (q() < 0.22) continue;
            winUnit(sideAdd, r, xw, syS, 0.86, whS, {
              frame, shut: shutters, lit: q() < lit ? 'winLit' : 'winDark',
              hood: !timber && q() < 0.5, lite: true,
            });
          }
        }
      }
    }

    /* ---- roof ---- */
    const ov = 0.46;
    const zc = (J - d) / 2;
    const spanD = d + J + 2 * ov;
    if (roofType === 'gable') {
      add(wall, triGeo(w / 2, roofH), M(0, H, J + 0.004));
      /* gable feature */
      if (roofH > 4.3) {
        if (r() < 0.42) {
          const oy = H + roofH * 0.3;
          add('trim', new THREE.TorusGeometry(0.38, 0.09, 6, 20), M(0, oy, J + 0.04));
          add('winDark', new THREE.CircleGeometry(0.34, 20), M(0, oy, J + 0.012));
          for (const s of [-1, 1]) {
            add('timber', Box(0.05, 0.7, 0.04, 0, oy, J + 0.03));
            add('timber', Box(0.7, 0.05, 0.04, 0, oy, J + 0.03));
          }
        } else {
          winUnit(add, r, 0, H + roofH * 0.14, 0.6, 1.14, { frame, shut: null, lit: 'winDark', z0: J, arch: 0.28 });
        }
      }
      addGableAlongZ(add, M(0, H + roofH, zc), w, spanD, roofH, ov);
      /* ridge tiles + finials */
      add('roof', Box(0.34, 0.13, spanD + 0.06, 0, H + roofH + 0.035, zc));
      add('roof', cylGeo(0.09, 0.09, spanD + 0.08, 8, 0, 0, 0), M(0, H + roofH + 0.14, zc, Math.PI / 2, 0, 0));
      /* bargeboards (front & back) */
      const bbA = Math.atan2(roofH, w / 2), bbL = Math.hypot(w / 2, roofH) + ov / Math.cos(bbA);
      for (const s of [-1, 1]) {
        for (const zz of [zc + spanD / 2 + 0.04, zc - spanD / 2 - 0.04]) {
          const cx = s * Math.cos(bbA) * bbL / 2, cy = H + roofH - Math.sin(bbA) * bbL / 2 + 0.05;
          add('trim', Bx(bbL, 0.25, 0.09, cx, cy, zz, 0, 0, -s * bbA));
          add('trim', Bx(bbL + 0.04, 0.08, 0.17, cx + s * Math.sin(bbA) * 0.13, cy + Math.cos(bbA) * 0.13, zz, 0, 0, -s * bbA));
        }
      }
      /* apex finial / weathervane */
      const zv = zc + spanD / 2;
      if (r() < 0.55) {
        const vy = H + roofH + 0.3;
        add('trim', Box(0.17, 0.22, 0.17, 0, vy, zv - 0.04));
        add('iron', cylGeo(0.022, 0.022, 1.3, 5, 0, 0, 0), M(0, vy + 0.8, zv - 0.04));
        add('gold', sphereGeo(0.08, 0, 0, 0, 8, 6), M(0, vy + 1.5, zv - 0.04));
        add('gold', Bx(0.46, 0.035, 0.055, 0, vy + 1.72, zv - 0.04, 0, 0, 0));
        add('gold', coneGeo(0.06, 0.4, 6), M(0, vy + 1.72, zv - 0.04, 0, 0, -Math.PI / 2));
        add('gold', Bx(0.24, 0.22, 0.035, 0, vy + 1.62, zv - 0.04, 0, 0, 0.4));
      } else {
        add('trim', Box(0.17, 0.22, 0.17, 0, H + roofH + 0.28, zv - 0.04));
        add('trim', sphereGeo(0.11, 0, 0, 0, 8, 6), M(0, H + roofH + 0.46, zv - 0.04));
        add('gold', coneGeo(0.065, 0.34, 6), M(0, H + roofH + 0.7, zv - 0.04));
      }
      /* eaves gutters along both flanks + downpipe */
      const eaveY = H - roofH * ov / (w / 2) - 0.02;
      for (const s of [-1, 1]) {
        add('iron', cylGeo(0.07, 0.07, spanD - 0.08, 6, 0, 0, 0), M(s * (w / 2 + ov - 0.03), eaveY, zc, Math.PI / 2, 0, 0));
      }
      if (!timber) {
        const s = r() < 0.5 ? 1 : -1;
        const px = s * (w / 2 - 0.44);
        add('iron', cylGeo(0.052, 0.052, H - 0.6, 6, 0, 0, 0), M(px, 0.4 + (H - 0.6) / 2, 0.17));
        add('iron', Box(0.17, 0.22, 0.18, px, eaveY - 0.2, 0.17));
        for (const py of [1.4, H * 0.5, H - 1.3]) add('iron', Box(0.16, 0.05, 0.2, px, py, 0.13));
      }
    } else {
      addGableAlongZ(add, M(0, H + roofH, zc, 0, Math.PI / 2, 0), spanD, w + 0.72, roofH, ov);
      /* ridge tiles */
      add('roof', Box(w + 0.78, 0.13, 0.34, 0, H + roofH + 0.035, zc));
      add('roof', cylGeo(0.09, 0.09, w + 0.8, 8, 0, 0, 0), M(0, H + roofH + 0.14, zc, 0, 0, Math.PI / 2));
      for (const s of [-1, 1]) add('roof', sphereGeo(0.14, 0, 0, 0, 8, 6), M(s * (w / 2 + 0.42), H + roofH + 0.16, zc));
      /* gable triangles on the flanks */
      for (const s of [-1, 1]) {
        add(wall, triGeo((d + J) / 2 + 0.01, roofH), M(s * (w / 2 - 0.004), H, zc, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0));
      }
      /* dormers */
      const nD = w > 10.8 ? 2 : 1;
      const xsD = nD === 2 ? [-w * 0.23, w * 0.23] : [0];
      for (const xd of xsD) {
        if (r() < 0.1) continue;
        addDormer(add, xd, H + 0.24, J - 0.16, wall, frame, lit, r);
      }
      /* front eave: rafter tails, gutter, downpipe */
      const zE = J + ov;
      const ndp = Math.max(3, Math.round(w / 0.66));
      for (let k = 0; k < ndp; k++) {
        const rx_ = -w / 2 + 0.35 + k * (w - 0.7) / (ndp - 1);
        add('timber', Box(0.09, 0.15, 0.36, rx_, H - 0.07, zE - 0.19));
      }
      add('iron', cylGeo(0.075, 0.075, w + 0.76, 6, 0, 0, 0), M(0, H - 0.03, zE + 0.02, 0, 0, Math.PI / 2));
      if (!timber) {
        const s = r() < 0.5 ? 1 : -1;
        const px = s * (w / 2 - 0.3);
        add('iron', cylGeo(0.052, 0.052, H - 0.6, 6, 0, 0, 0), M(px, 0.4 + (H - 0.6) / 2, 0.2));
        add('iron', Box(0.17, 0.22, 0.18, px, H - 0.24, 0.2));
        for (const py of [1.4, H * 0.5, H - 1.3]) add('iron', Box(0.16, 0.05, 0.2, px, py, 0.16));
      }
    }

    /* ---- chimney: stack, shoulders, capping, pots ---- */
    const topY = H + roofH + 1.15;
    const chS = r() > 0.5 ? 1 : -1;
    const chX = roofType === 'gable' ? chS * w * 0.2 : chS * w * 0.27;
    const chZ = roofType === 'gable' ? zc + (r() - 0.5) * d * 0.5 : zc;
    const baseY = H + roofH * 0.42;
    const chB = r() < 0.4 ? 'wallOchre' : ((groundWall || wall) === 'wallStone' ? 'wallOchre' : 'wallStone');
    add(chB, Box(0.78, topY - baseY, 0.72, chX, (topY + baseY) / 2, chZ));
    add('trim', Box(0.94, 0.16, 0.88, chX, topY - 0.34, chZ));
    add('trim', Box(0.88, 0.18, 0.82, chX, topY - 0.12, chZ));
    add('trim', Box(1.06, 0.11, 1.0, chX, topY + 0.04, chZ));
    const nPots = 2 + ((r() * 2) | 0);
    for (let k = 0; k < nPots; k++) {
      const ox = nPots === 2 ? (k ? 0.2 : -0.2) : (k - 1) * 0.26;
      add('terracotta', cylGeo(0.095, 0.135, 0.5, 9, 0, 0, 0), M(chX + ox, topY + 0.36, chZ + (k % 2 ? -0.02 : 0.02)));
      add('terracotta', cylGeo(0.125, 0.125, 0.055, 9, 0, 0, 0), M(chX + ox, topY + 0.62, chZ));
      if (k === 0 && r() < 0.45) add('terracotta', coneGeo(0.16, 0.17, 8, 0, 0, 0), M(chX + ox, topY + 0.72, chZ));
      else add('iron', cylGeo(0.02, 0.02, 0.01, 4), M(chX + ox, topY + 0.66, chZ));
    }
  }

  const HOUSES = [];
  function houseAt(Rf, ac, w, ringIdx, r) {
    const x = Rf * Math.cos(ac), z = Rf * Math.sin(ac);
    const yaw = Math.atan2(-Math.cos(ac), -Math.sin(ac));
    const wallPool = ['wallCream', 'wallCream', 'wallCream', 'wallOchre', 'wallOchre', 'wallRose', 'wallGrey', 'wallGrey', 'wallStone', 'wallStone'];
    const wall = wallPool[(r() * wallPool.length) | 0];
    const timber = wall !== 'wallStone' && r() < 0.55;
    const nF = ringIdx === 0 ? (r() < 0.22 ? 2 : r() < 0.82 ? 3 : 4) : (r() < 0.5 ? 3 : 4);
    const floors = [];
    for (let i = 0; i < nF; i++) floors.push(i === 0 ? 3.5 + r() * 0.5 : 2.9 + r() * 0.45);
    const roofType = r() < 0.58 ? 'gable' : 'eaves';
    const roofH = roofType === 'gable' ? 4.6 + r() * 2.1 : 3.6 + r() * 1.5;
    const d = ringIdx === 0 ? 8.6 + r() * 2.2 : 9.8 + r() * 2.4;
    const shutters = r() < 0.66 ? ['shutterGreen', 'shutterBlue', 'shutterRed', 'shutterGrey'][(r() * 4) | 0] : null;
    const groundWall = (wall !== 'wallStone' && r() < 0.42) ? 'wallStone' : wall;
    const shop = ringIdx === 0 && r() < 0.26 && w > 9.6;
    const awning = ['canvasRed', 'canvasBlue', 'canvasGreen'][(r() * 3) | 0];
    addHouse(M(x, GY, z, 0, yaw, 0), {
      w, d, floors, roofH, roofType, wall, groundWall, timber, shutters, shop, awning,
      lit: 0.32 + r() * 0.42, r,
    });
    HOUSES.push({ x, z, w, d, ac, ringIdx });
  }

  const gaps = [
    { c: 90 * DEG, h: 11.4 * DEG },  // avenue
    { c: 0, h: 9 * DEG },            // east street
    { c: 180 * DEG, h: 9 * DEG },    // west street
    { c: 270 * DEG, h: 6.5 * DEG },  // lane behind the apse
  ];
  const norm = (a) => { a %= Math.PI * 2; return a < 0 ? a + Math.PI * 2 : a; };
  function freeArcs() {
    const m = [];
    for (const g of gaps) m.push({ a: norm(g.c - g.h), t: 's' }, { a: norm(g.c + g.h), t: 'e' });
    m.sort((p, q) => p.a - q.a);
    const arcs = [];
    for (let i = 0; i < m.length; i++) {
      if (m[i].t !== 'e') continue;
      for (let k = 1; k <= m.length; k++) {
        const mm = m[(i + k) % m.length];
        if (mm.t === 's') {
          let a0 = m[i].a, a1 = mm.a; if (a1 <= a0) a1 += Math.PI * 2;
          arcs.push([a0, a1]); break;
        }
      }
    }
    return arcs;
  }
  const arcs = freeArcs();
  function packRing(Rf, ringIdx, seed) {
    const r = rng(seed);
    for (const [a0, a1] of arcs) {
      let a = a0 + 0.35 / Rf;
      const end = a1 - 0.35 / Rf;
      let guard = 0;
      while (a < end && guard++ < 60) {
        let w = (ringIdx === 0 ? 10.4 + r() * 6.0 : 12.6 + r() * 6.4) * (1 + ringIdx * 0.06);
        let da = w / Rf;
        if (a + da > end) {
          const rem = (end - a) * Rf;
          if (rem < 7.5) break;
          w = rem; da = w / Rf;
        }
        houseAt(Rf, a + da / 2, w, ringIdx, r);
        const lane = r() < 0.14 ? 2.2 + r() * 1.3 : (r() < 0.55 ? 0 : 0.36);
        a += da + lane / Rf;
      }
    }
  }
  packRing(94.5, 0, 20261);
  packRing(112.5, 1, 38717);

  /* ---- street beyond the bridge (toward the city gate) ---- */
  {
    const r = rng(51423);
    for (const sx of [-1, 1]) {
      let z = 172.5;
      while (z < 231) {
        const w = 10.5 + r() * 4.5;
        if (z + w > 235) break;
        const d = 9.0 + r() * 1.8;
        const frontX = 17.6;
        const cx = sx * (frontX + d / 2);
        const yaw = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        const wallPool = ['wallCream', 'wallOchre', 'wallRose', 'wallGrey', 'wallStone'];
        const wall = wallPool[(r() * wallPool.length) | 0];
        const timber = wall !== 'wallStone' && r() < 0.5;
        const nF = 3 + (r() < 0.5 ? 1 : 0);
        const floors = []; for (let i = 0; i < nF; i++) floors.push(i === 0 ? 3.5 + r() * 0.4 : 2.9 + r() * 0.4);
        const roofType = r() < 0.5 ? 'gable' : 'eaves';
        const roofH = roofType === 'gable' ? 4.4 + r() * 1.8 : 3.6 + r() * 1.3;
        const shutters = r() < 0.6 ? ['shutterGreen', 'shutterBlue', 'shutterRed', 'shutterGrey'][(r() * 4) | 0] : null;
        addHouse(M(cx, GY, z + w / 2, 0, yaw, 0), {
          w, d, floors, roofH, roofType, wall, groundWall: wall, timber, shutters, shop: false,
          awning: 'canvasRed', lit: 0.35 + r() * 0.4, r,
        });
        z += w + (r() < 0.25 ? 1.8 : 0.3);
      }
    }
  }

  /* ---- far city gate closing the avenue ---- */
  {
    const zc = 240.5, w = 35, h = 12.5, hd = 1.3;
    const R = rng(90210);
    const gf = mkAdd(M(0, GY, zc - hd, 0, Math.PI, 0));   // town-side face (local +z out)
    const gb = mkAdd(M(0, GY, zc + hd));                  // country-side face

    /* curtain wall with pointed arch opening */
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.closePath();
    sh.holes.push(pointedHole(8.8, 0, 10.2, 0));
    const wallGeo = new THREE.ExtrudeGeometry(sh, { depth: hd * 2, bevelEnabled: false, curveSegments: 16 });
    tctx.add('wallStone', wallGeo, M(0, GY, zc - hd));

    /* front (town) and back facades */
    for (const F of [gf, gb]) {
      const segW = w / 2 - 4.5;
      for (const s of [-1, 1]) {
        const cx = s * (4.5 + segW / 2);
        F('trim', Box(segW, 0.95, 0.28, cx, 0.475, 0.04));         // plinth
        F('trim', Box(segW, 0.14, 0.36, cx, 1.0, 0.06));
        F('trim', Box(segW, 0.16, 0.18, cx, 8.05, 0.02));          // string course
        F('trim', Box(segW, 0.09, 0.27, cx, 8.22, 0.04));
        F('trim', Box(segW, 0.26, 0.11, cx, 11.86, 0.02));
        F('trim', Box(segW, 0.1, 0.19, cx, 12.04, 0.03));
        /* corbel table under the parapet */
        for (let vx = cx - segW / 2 + 0.42; vx < cx + segW / 2 - 0.28; vx += 0.72) {
          F('trim', Box(0.26, 0.3, 0.28, vx, h + 0.0, 0.09));
          F('trim', Box(0.17, 0.15, 0.42, vx, h + 0.1, 0.11));
        }
      }
      /* stepped arch orders */
      F('trim', archRingGeo(8.8, 10.2, 0.62, 0.36), M(0, 0, 0));
      F('trim', archRingGeo(10.04, 11.43, 0.5, 0.2), M(0, 0, 0));
      /* keystone cartouche */
      F('trim', Box(0.8, 1.02, 0.44, 0, 10.68, 0.1));
      F('trim', Box(0.58, 0.52, 0.1, 0, 10.68, 0.34));
      F('gold', Bx(0.3, 0.3, 0.06, 0, 10.68, 0.41, 0, 0, Math.PI / 4));
      /* lanterns flanking the arch */
      for (const s of [-1, 1]) {
        const lx = s * 6.55, ly = 5.45;
        F('iron', Box(0.06, 0.06, 0.66, lx, ly + 0.44, 0.36));
        F('iron', Bx(0.05, 0.05, 0.62, lx, ly + 0.2, 0.16, 0.9, 0, 0));
        F('iron', new THREE.TorusGeometry(0.09, 0.028, 5, 10), M(lx, ly + 0.28, 0.4));
        F('glow', Box(0.24, 0.38, 0.24, lx, ly - 0.14, 0.66));
        F('iron', Box(0.3, 0.05, 0.3, lx, ly + 0.08, 0.66));
        F('iron', Box(0.22, 0.06, 0.22, lx, ly - 0.36, 0.66));
        for (const q of [-1, 1]) F('iron', Box(0.035, 0.38, 0.035, lx + q * 0.125, ly - 0.14, 0.66));
        F('iron', coneGeo(0.2, 0.17, 4, 0, 0, 0), M(lx, ly + 0.18, 0.66, 0, Math.PI / 4, 0));
      }
      /* wall lanterns further out along the curtain */
      for (const s of [-1, 1]) {
        const lx = s * 11.2, ly = 5.6;
        F('iron', Box(0.055, 0.055, 0.5, lx, ly + 0.36, 0.25));
        F('glow', Box(0.2, 0.3, 0.2, lx, ly, 0.44));
        F('iron', Box(0.25, 0.04, 0.25, lx, ly + 0.18, 0.44));
        F('iron', Box(0.16, 0.05, 0.16, lx, ly - 0.17, 0.44));
      }
    }

    /* crenellated parapet on the curtain wall */
    tctx.add('trim', Box(w + 0.06, 0.3, 3.34), M(0, GY + h + 0.16, zc));
    tctx.add('trim', Box(w + 0.16, 0.1, 3.48), M(0, GY + h + 0.36, zc));
    for (const sz of [-1, 1]) {
      const zz = zc + sz * 1.3;
      for (let x = -w / 2 + 0.8; x <= w / 2 - 0.8; x += 2.1) {
        if (Math.abs(x) < 5.3) continue;
        tctx.add('wallStone', Box(1.14, 1.0, 0.66), M(x, GY + h + 0.4 + 0.5, zz));
        tctx.add('trim', Box(1.26, 0.13, 0.78), M(x, GY + h + 0.4 + 1.06, zz));
      }
    }

    /* raised portcullis inside the arch */
    for (let px = -3.3; px <= 3.31; px += 0.825) {
      tctx.add('iron', Box(0.11, 3.0, 0.11), M(px, GY + 8.35, zc));
      tctx.add('iron', coneGeo(0.085, 0.34, 4, 0, 0, 0), M(px, GY + 6.68, zc, Math.PI, 0, 0));
    }
    for (const py of [7.25, 8.05, 8.85, 9.62]) {
      const bw = py > 9.4 ? 5.2 : 7.0;
      tctx.add('iron', Box(bw, 0.11, 0.1), M(0, GY + py, zc));
    }

    /* gate leaves swung back against the facade */
    for (const s of [-1, 1]) {
      const ang = s > 0 ? 0.24 : Math.PI - 0.24;
      const leaf = mkAdd(M(s * 5.55, GY, zc - hd - 0.52, 0, ang, 0));
      leaf('door', boxGeo(3.5, 6.6, 0.2), M(1.75, 3.3, 0));
      for (const yy of [0.72, 1.62, 2.52, 3.3, 4.08, 4.98, 5.88]) leaf('iron', boxGeo(3.56, 0.14, 0.05), M(1.75, yy, 0.115));
      leaf('iron', boxGeo(0.22, 6.6, 0.06), M(3.42, 3.3, 0.115));
      for (const yy of [1.2, 3.3, 5.4]) leaf('iron', Box(0.1, 0.1, 0.06, 3.42, yy, 0.15));
      leaf('iron', new THREE.TorusGeometry(0.14, 0.035, 5, 12), M(2.9, 2.6, 0.15));
    }

    /* flanking drum towers */
    for (const sx of [-1, 1]) {
      const tx = sx * 13.6;
      const tm = mkAdd(M(tx, GY, zc));
      const fF = mkAdd(M(tx, GY, zc - 4.3, 0, Math.PI, 0));   // town side
      const fB = mkAdd(M(tx, GY, zc + 4.3));                  // country side
      const fO = mkAdd(M(tx + sx * 4.3, GY, zc, 0, sx * Math.PI / 2, 0));   // outer side
      const fI = mkAdd(M(tx - sx * 4.3, GY, zc, 0, -sx * Math.PI / 2, 0));  // inner side

      /* plinth, shaft, string courses */
      tm('trim', Box(9.36, 0.9, 9.36, 0, 0.45, 0));
      tm('trim', Box(9.0, 0.5, 9.0, 0, 1.15, 0));
      tm('trim', Box(9.18, 0.14, 9.18, 0, 1.46, 0));
      tm('wallStone', Box(8.6, 18.6, 8.6, 0, 1.4 + 9.3, 0));
      for (const [sy, bw] of [[7.5, 8.86], [13.9, 8.84], [19.4, 8.86]]) {
        tm('trim', Box(bw, 0.2, bw, 0, sy, 0));
        tm('trim', Box(bw + 0.2, 0.15, bw + 0.2, 0, sy + 0.17, 0));
        tm('trim', Box(bw + 0.08, 0.08, bw + 0.08, 0, sy - 0.14, 0));
      }
      /* corner pilaster strips (alternating long/short blocks) */
      let qi = 0;
      for (let qy = 1.7; qy < 19.0; qy += 0.62, qi++) {
        const ql = qi % 2 ? 0.5 : 0.88;
        for (const ax of [-1, 1]) for (const az of [-1, 1]) {
          tm('trim', Box(ql, 0.55, 0.13, ax * (4.3 - ql / 2 + 0.02), qy + 0.3, az * 4.3));
          tm('trim', Box(0.13, 0.55, ql, ax * 4.3, qy + 0.3, az * (4.3 - ql / 2 + 0.02)));
        }
      }
      /* corbelled gallery + parapet + merlons on all four faces */
      tm('trim', Box(8.96, 0.32, 8.96, 0, 20.12, 0));
      for (const F of [fF, fB, fO, fI]) {
        F('wallStone', Box(8.6, 1.12, 0.52, 0, 20.78, 0.02));
        F('trim', Box(8.98, 0.15, 0.7, 0, 21.4, 0.02));
        for (let c = -3.6; c <= 3.61; c += 0.8) {
          F('trim', Box(0.26, 0.34, 0.3, c, 19.84, 0.11));
          F('trim', Box(0.18, 0.16, 0.44, c, 19.94, 0.13));
        }
        for (const mx of [-3.15, -1.05, 1.05, 3.15]) {
          F('wallStone', Box(1.18, 0.96, 0.58, mx, 21.48 + 0.48, 0.02));
          F('trim', Box(1.3, 0.12, 0.7, mx, 21.48 + 0.96 + 0.06, 0.02));
        }
      }
      /* corner piers */
      for (const ax of [-1, 1]) for (const az of [-1, 1]) {
        tm('wallStone', Box(1.12, 1.5, 1.12, ax * 4.05, 21.68, az * 4.05));
        tm('trim', Box(1.3, 0.14, 1.3, ax * 4.05, 22.5, az * 4.05));
        tm('trim', sphereGeo(0.24, 0, 0, 0, 8, 6), M(ax * 4.05, 22.78, az * 4.05));
      }
      /* slate pyramid roof + finial */
      tm('roof', coneGeo(5.55, 7.3, 4, 0, 0, 0), M(0, 20.35 + 3.65, 0, 0, Math.PI / 4, 0));
      tm('roof', Box(2.0, 0.3, 2.0, 0, 27.56, 0));
      tm('trim', Box(0.34, 0.3, 0.34, 0, 27.8, 0));
      tm('iron', cylGeo(0.032, 0.032, 2.0, 6, 0, 0, 0), M(0, 28.8, 0));
      tm('gold', sphereGeo(0.15, 0, 0, 0, 10, 8), M(0, 28.92, 0));
      tm('iron', Bx(1.5, 0.04, 0.05, 0, 29.5, 0, 0, 0, 0));
      tm('gold', coneGeo(0.09, 0.52, 6, 0, 0, 0), M(0, 29.5, 0, 0, 0, -Math.PI / 2));
      tm('gold', Bx(0.62, 0.42, 0.04, 0, 29.5, 0, 0, 0, 0.35));

      /* windows, arrow slits, banners on the town face */
      const slit = (F, x, sy) => {
        F('winDark', Box(0.19, 1.32, 0.06, x, sy + 0.66, 0.02));
        F('trim', Box(0.48, 0.15, 0.17, x, sy + 1.39, 0.045));
        F('trim', Box(0.48, 0.14, 0.22, x, sy - 0.06, 0.055));
        F('trim', Box(0.115, 1.32, 0.15, x - 0.16, sy + 0.66, 0.04));
        F('trim', Box(0.115, 1.32, 0.15, x + 0.16, sy + 0.66, 0.04));
      };
      slit(fF, 0, 4.35);
      winUnit(fF, R, 0, 8.32, 0.84, 1.66, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      winUnit(fF, R, 0, 15.05, 0.84, 1.7, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      slit(fF, 0, 17.9);
      slit(fB, 0, 4.35);
      winUnit(fB, R, 0, 8.32, 0.84, 1.66, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      winUnit(fB, R, 0, 15.05, 0.84, 1.7, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      slit(fO, 0, 4.35);
      winUnit(fO, R, 0, 8.32, 0.84, 1.66, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      winUnit(fO, R, 0, 15.05, 0.84, 1.7, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      winUnit(fI, R, 0, 15.05, 0.84, 1.7, { frame: 'trim', shut: null, lit: 'winDark', hood: true, arch: 0.26 });
      /* hanging banner on town and country faces */
      for (const F of [fF, fB]) {
        F('iron', cylGeo(0.035, 0.035, 0.86, 6, 0, 0, 0), M(2.55, 18.72, 0.42, Math.PI / 2, 0, 0));
        F('iron', Box(0.12, 0.12, 0.2, 2.55, 18.72, 0.08));
        F('gold', sphereGeo(0.07, 0, 0, 0, 8, 6), M(2.55, 18.72, 0.88));
        F('bannerRed', bannerGeo(), M(2.55, 16.86, 0.66));
      }
      /* lucarne on the town-side roof slope */
      const yL = 20.7;
      tm('wallStone', Box(1.16, 1.24, 1.85, 0, yL + 0.62, -3.22));
      winUnit(mkAdd(M(tx, GY, zc - 4.14, 0, Math.PI, 0)), R, 0, yL + 0.34, 0.54, 0.8, { frame: 'trim', lit: 'winDark' });
      addGableAlongZ((b, geo, m) => tctx.add(b, geo, m), M(tx, GY + yL + 1.24, zc - 3.2), 1.64, 1.95, 0.5, 0.22);
      tm('roof', Box(0.2, 0.13, 2.1, 0, yL + 1.24 + 0.56, -3.2));
      tctx.add('gold', sphereGeo(0.065, 0, 0, 0, 7, 5), M(tx, GY + yL + 1.24 + 0.52 + 0.38, zc - 4.24));
    }
  }

  /* ================================================================ */
  /*  River, quays and the three-arch stone bridge                     */
  /* ================================================================ */
  const RIVER = { z0: 132, z1: 162, y: -1.32, half: 282 };
  // quay walls
  for (const zc of [132.18, 161.82]) {
    tctx.add('wallStone', Box(RIVER.half * 2, 2.15, 0.95), M(0, -1.42, zc));
    tctx.add('trim', Box(RIVER.half * 2, 0.17, 1.25), M(0, -0.255, zc));
  }
  // river parapets (with a gap for the bridge)
  for (const zc of [132.2, 161.8]) {
    for (const s of [-1, 1]) {
      const x0 = s * 14.6, x1 = s * RIVER.half;
      const len = Math.abs(x1 - x0), cx = (x0 + x1) / 2;
      tctx.add('wallStone', Box(len, 0.86, 0.42), M(cx, 0.09, zc));
      tctx.add('trim', Box(len, 0.13, 0.6), M(cx, 0.585, zc));
      // piers every ~11 m
      const n = Math.floor(len / 11);
      for (let k = 0; k <= n; k++) {
        const px = x0 + s * (k / n) * len;
        if (Math.abs(px) < 16 || Math.abs(px) > RIVER.half - 2) continue;
        tctx.add('trim', Box(0.72, 1.22, 0.72), M(px, 0.27, zc));
        tctx.add('trim', Box(0.86, 0.14, 0.86), M(px, 0.95, zc));
        tctx.add('trim', sphereGeo(0.2, 0, 0, 0, 10, 8), M(px, 1.14, zc));
      }
    }
  }
  /* ---- water meshes ---- */
  const wTex = makeWaterTextures(aniso);
  const riverMat = std({
    map: cloneTex(wTex.map, 30, 1.7), bumpMap: cloneTex(wTex.bump, 30, 1.7), bumpScale: 0.5,
    color: 0xdfe8e6, roughness: 0.1, metalness: 0.32, envMapIntensity: 0.95,
  });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(RIVER.half * 2, 30.4), riverMat);
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, RIVER.y, 147);
  group.add(river);
  const riverMaps = [riverMat.map, riverMat.bumpMap];

  /* ---- bridge ---- */
  const BR = { z0: 130.2, z1: 163.8, zc: 147, half: 16.8 };
  const deckY = (z) => 0.42 + 0.78 * (1 - Math.pow((z - BR.zc) / BR.half, 2));
  {
    const U = (z) => -z;
    const sh = new THREE.Shape();
    sh.moveTo(U(BR.z0), -2.35);
    sh.lineTo(U(BR.z0), deckY(BR.z0) - 0.04);
    const N = 22;
    for (let i = 1; i <= N; i++) {
      const z = BR.z0 + (BR.z1 - BR.z0) * (i / N);
      sh.lineTo(U(z), deckY(z) - 0.04);
    }
    sh.lineTo(U(BR.z1), -2.35);
    sh.closePath();
    const holes = [
      { zc: 147, half: 4.35, spring: -1.22, rise: 1.7 },
      { zc: 137.15, half: 3.5, spring: -1.22, rise: 1.26 },
      { zc: 156.85, half: 3.5, spring: -1.22, rise: 1.26 },
    ];
    for (const h of holes) {
      const p = new THREE.Path();
      p.moveTo(U(h.zc - h.half), -2.35);
      p.lineTo(U(h.zc - h.half), h.spring);
      p.absellipse(U(h.zc), h.spring, h.half, h.rise, Math.PI, 0, true);
      p.lineTo(U(h.zc + h.half), -2.35);
      p.closePath();
      sh.holes.push(p);
    }
    const wallGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.95, bevelEnabled: false, curveSegments: 16 });
    tctx.add('wallStone', wallGeo, M(12.85, 0, 0, 0, Math.PI / 2, 0));
    tctx.add('wallStone', wallGeo, M(-13.8, 0, 0, 0, Math.PI / 2, 0));

    // deck ribbon (top + soffit)
    const pos = [];
    const NR = 26, x0 = -13.86, x1 = 13.86;
    const quad = (ya, za, yb, zb, flip) => {
      const A = [x0, ya, za], B = [x1, ya, za], C = [x1, yb, zb], D = [x0, yb, zb];
      if (!flip) pos.push(...A, ...B, ...C, ...A, ...C, ...D);
      else pos.push(...A, ...C, ...B, ...A, ...D, ...C);
    };
    for (let i = 0; i < NR; i++) {
      const za = BR.z0 + (BR.z1 - BR.z0) * i / NR, zb = BR.z0 + (BR.z1 - BR.z0) * (i + 1) / NR;
      quad(deckY(za), za, deckY(zb), zb, false);
      quad(deckY(za) - 0.38, za, deckY(zb) - 0.38, zb, true);
    }
    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    deckGeo.computeVertexNormals();
    tctx.add('pave', deckGeo, IDENT);

    // approach ramps
    const rampA = -Math.atan2(0.75, 4.2);
    tctx.add('pave', boxGeo(27.7, 0.3, 4.62), M(0, -0.105, 128.1, rampA, 0, 0));
    tctx.add('pave', boxGeo(27.7, 0.3, 4.62), M(0, -0.105, 165.9, -rampA, 0, 0));

    // cutwaters on the piers
    for (const zc of [141.5, 152.5]) {
      for (const sx of [-1, 1]) {
        const pts = sx > 0
          ? [[13.4, zc - 0.98], [13.4, zc + 0.98], [15.55, zc]]
          : [[-13.4, zc - 0.98], [-15.55, zc], [-13.4, zc + 0.98]];
        const cs = new THREE.Shape();
        pts.forEach(([px, pz], i) => { if (i === 0) cs.moveTo(px, -pz); else cs.lineTo(px, -pz); });
        cs.closePath();
        const cg = new THREE.ExtrudeGeometry(cs, { depth: 3.1, bevelEnabled: false });
        tctx.add('wallStone', cg, M(0, -2.4, 0, -Math.PI / 2, 0, 0));
        tctx.add('trim', Box(sx > 0 ? 2.5 : 2.5, 0.16, 1.25), M(sx * 14.45, 0.72, zc));
      }
    }

    // balustrades + lanterns
    for (const sx of [-1, 1]) {
      const x = sx * 13.42;
      const segs = 12;
      for (let i = 0; i < segs; i++) {
        const za = BR.z0 + 0.5 + (BR.z1 - BR.z0 - 1.0) * i / segs, zb = BR.z0 + 0.5 + (BR.z1 - BR.z0 - 1.0) * (i + 1) / segs;
        const zm = (za + zb) / 2, len = zb - za;
        const ya = deckY(za), yb = deckY(zb), ym = (ya + yb) / 2;
        const slope = Math.atan2(yb - ya, len);
        tctx.add('trim', boxGeo(0.34, 0.14, len + 0.02), M(x, ym + 0.09, zm, -slope, 0, 0));
        tctx.add('trim', boxGeo(0.42, 0.17, len + 0.02), M(x, ym + 1.06, zm, -slope, 0, 0));
        const nb2 = Math.max(2, Math.round(len / 1.02));
        for (let k = 0; k < nb2; k++) {
          const z = za + (k + 0.5) * len / nb2, y = deckY(z);
          tctx.add('trim', Box(0.19, 0.82, 0.19, x, y + 0.57, z));
          tctx.add('trim', Box(0.25, 0.1, 0.25, x, y + 0.21, z));
        }
      }
      for (const z of [BR.z0 + 0.5, 141.5, 152.5, BR.z1 - 0.5]) {
        const y = deckY(z);
        tctx.add('trim', Box(0.74, 1.4, 0.98, x, y + 0.7, z));
        tctx.add('trim', Box(0.92, 0.14, 1.16, x, y + 1.44, z));
        tctx.add('iron', cylGeo(0.07, 0.11, 1.25, 8, x, y + 2.13, z));
        tctx.add('glow', Box(0.3, 0.42, 0.3, x, y + 2.92, z));
        tctx.add('iron', Box(0.35, 0.05, 0.35, x, y + 2.69, z));
        tctx.add('iron', coneGeo(0.27, 0.24, 4, x, y + 3.25, z, 0, Math.PI / 4, 0));
      }
    }
  }

  /* ================================================================ */
  /*  Grand fountain on the plaza                                      */
  /* ================================================================ */
  const FNT = { x: 0, z: 66 };
  let fntWaterMesh = null;
  {
    const base = M(FNT.x, GY, FNT.z);
    const add = mkAdd(base);
    const stone = (geo, m) => add('trim', geo, m);
    const cyl = (rt, rb, h, seg, x, y, z) => cylGeo(rt, rb, h, seg, x, y, z);
    // stepped surround + basin
    stone(cyl(9.6, 9.86, 0.22, 48, 0, 0.11, 0));
    stone(cyl(8.9, 9.12, 0.22, 48, 0, 0.33, 0));
    // open-ended basin wall so the water inside stays visible
    add('trim', new THREE.CylinderGeometry(7.45, 7.78, 0.95, 48, 1, true), M(0, 0.805, 0));
    stone(torusGeo(7.42, 0.24, 10, 56), M(0, 1.32, 0, Math.PI / 2, 0, 0));

    // plinth + rock + four evangelists
    stone(cyl(2.32, 2.62, 0.7, 16, 0, 0.86, 0));
    add('trim', roughSphere(1.95, 0.16, 3.7), M(0, 1.45, 0, 0, 0, 0, 1, 0.66, 1));
    const variants = ['saint', 'angel', 'bishop', 'madonna'];
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      addStatue(tctx, FNT.x + Math.sin(a) * 1.66, GY + 1.42, FNT.z + Math.cos(a) * 1.66, a, 2.45, variants[i]);
    }
    // central stem + upper bowls
    stone(cyl(0.42, 0.64, 1.55, 12, 0, 3.55, 0));
    stone(cyl(2.15, 0.6, 0.62, 26, 0, 4.55, 0));
    stone(torusGeo(2.08, 0.12, 8, 40), M(0, 4.86, 0, Math.PI / 2, 0, 0));
    stone(cyl(0.26, 0.34, 0.95, 12, 0, 5.32, 0));
    stone(cyl(0.95, 0.3, 0.36, 18, 0, 6.0, 0));
    stone(torusGeo(0.92, 0.075, 6, 24), M(0, 6.18, 0, Math.PI / 2, 0, 0));
    stone(cyl(0.26, 0.32, 0.5, 10, 0, 6.42, 0));
    addStatue(tctx, FNT.x, GY + 6.62, FNT.z, 0, 1.55, 'angel');
    // 8 falling water streams from the upper bowl
    const jetB = (rt, rb, h, seg, m) => add('jet', cylGeo(rt, rb, h, seg), m);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rA = 2.12, yA = 4.84, rB = 2.98, yB = 1.18;
      const len = Math.hypot(rB - rA, yA - yB) + 0.15;
      const tilt = Math.atan2(rB - rA, yA - yB);
      const rm = 2.36;
      jetB(0.014, 0.036, len, 7, M(Math.sin(a) * rm, (yA + yB) / 2, Math.cos(a) * rm, tilt, a, 0));
    }
    // low splash ring on the basin surface
    add('jet', torusGeo(2.98, 0.034, 5, 40), M(0, 1.17, 0, Math.PI / 2, 0, 0));
    // ---- basin water surface (separate animated mesh) ----
    const fntMat = std({
      map: cloneTex(wTex.map, 2.3, 2.3), bumpMap: cloneTex(wTex.bump, 2.3, 2.3), bumpScale: 0.85,
      color: 0x9db4b6, roughness: 0.16, metalness: 0.2, envMapIntensity: 0.55,
    });
    const fntWater = new THREE.Mesh(new THREE.CircleGeometry(7.58, 56), fntMat);
    fntWater.rotation.x = -Math.PI / 2;
    fntWater.position.set(FNT.x, GY + 1.19, FNT.z);
    group.add(fntWater);
    fntWaterMesh = fntWater;
    // exposed for update() / setNight()
    FNT.maps = [fntMat.map, fntMat.bumpMap];
    FNT.mat = fntMat;
  }

  /* ================================================================ */
  /*  Plaza monuments, benches, market stalls, carts, props            */
  /* ================================================================ */
  function addMonument(x, z, yaw, variant) {
    const add = mkAdd(M(x, GY, z, 0, yaw, 0));
    add('trim', Box(4.3, 0.36, 4.3, 0, 0.18, 0));
    add('trim', Box(3.55, 0.36, 3.55, 0, 0.54, 0));
    add('trim', Box(2.72, 0.22, 2.72, 0, 0.83, 0));
    add('trim', Box(2.28, 2.45, 2.28, 0, 2.16, 0));
    add('trim', Box(2.62, 0.2, 2.62, 0, 3.48, 0));
    add('trim', Box(2.42, 0.26, 2.42, 0, 3.71, 0));
    add('gold', Box(1.16, 0.62, 0.06, 0, 2.16, 1.16));
    add('gold', Box(1.24, 0.06, 0.09, 0, 2.5, 1.16));
    add('gold', Box(1.24, 0.06, 0.09, 0, 1.82, 1.16));
    addStatue(tctx, x + Math.sin(yaw) * 0.0, GY + 3.84, z + Math.cos(yaw) * 0.0, yaw, 2.66, variant);
  }
  addMonument(-25, 51, 0, 'bishop');
  addMonument(25, 51, 0, 'king');

  function addBench(cx, cz, yaw) {
    const add = mkAdd(M(cx, GY, cz, 0, yaw, 0));
    for (const zo of [-0.18, 0, 0.18]) add('timber', Box(2.1, 0.06, 0.15, 0, 0.47, zo));
    for (const s of [-1, 1]) {
      add('trim', Box(0.15, 0.45, 0.52, s * 0.82, 0.225, 0));
      add('timber', Bx(0.07, 0.62, 0.07, s * 0.82, 0.72, -0.3, 0.14, 0, 0));
    }
    add('timber', Bx(2.1, 0.16, 0.05, 0, 0.72, -0.26, 0.14, 0, 0));
    add('timber', Bx(2.1, 0.16, 0.05, 0, 0.94, -0.31, 0.14, 0, 0));
  }
  for (const a of [45, 135, 225, 315]) {
    const rad = a * DEG;
    const r = 12.1;
    addBench(FNT.x + Math.sin(rad) * r, FNT.z + Math.cos(rad) * r, rad + Math.PI);
  }

  function addStall(cx, cz, yaw, cB, r) {
    const add = mkAdd(M(cx, GY, cz, 0, yaw, 0));
    for (const s of [-1, 1]) {
      add('timber', Box(0.11, 2.56, 0.11, s * 1.68, 1.28, -0.95));
      add('timber', Box(0.11, 2.06, 0.11, s * 1.68, 1.03, 0.88));
    }
    add('door', Box(3.34, 0.08, 1.32, 0, 0.86, -0.04));
    add('door', Box(3.2, 0.16, 0.05, 0, 0.74, 0.6));
    for (const sx of [-1, 1]) for (const sz of [-0.52, 0.52]) add('timber', Box(0.08, 0.82, 0.08, sx * 1.52, 0.41, sz));
    add(cB, Bx(3.96, 0.05, 2.1, 0, 2.31, -0.03, 0.278, 0, 0));
    add(cB, Box(3.96, 0.28, 0.045, 0, 1.93, 1.0));
    // goods
    const kinds = ['apple', 'pumpkin', 'cabbage', 'cream'];
    const xsG = [-1.18, -0.4, 0.42, 1.2];
    for (let ci = 0; ci < 4; ci++) {
      const gx = xsG[ci], k = kinds[(ci + ((r() * 4) | 0)) % 4];
      add('door', Box(0.66, 0.22, 0.5, gx, 1.01, -0.08));
      for (const dx of [-0.2, 0, 0.2]) for (const dz of [-0.12, 0.12]) {
        const rr = 0.095 + r() * 0.025;
        add(k, new THREE.IcosahedronGeometry(rr, 1), M(gx + dx + (r() - 0.5) * 0.04, 1.19 + r() * 0.03, -0.08 + dz));
      }
    }
    // barrel + crate beside the stall
    add('door', cylGeo(0.33, 0.33, 0.9, 12, 2.12, 0.45, 0.32));
    add('iron', torusGeo(0.34, 0.028, 5, 14), M(2.12, 0.25, 0.32, Math.PI / 2, 0, 0));
    add('iron', torusGeo(0.34, 0.028, 5, 14), M(2.12, 0.68, 0.32, Math.PI / 2, 0, 0));
    add('door', Bx(0.62, 0.5, 0.62, -2.05, 0.25, 0.3, 0, 0.12, 0));
    add('door', Bx(0.5, 0.4, 0.5, -2.05, 0.7, 0.33, 0, 0.5, 0));
    // lantern
    add('iron', Box(0.045, 0.045, 0.34, 1.56, 1.94, 0.76));
    add('glow', Box(0.17, 0.24, 0.17, 1.56, 1.74, 0.9));
    add('iron', Box(0.21, 0.035, 0.21, 1.56, 1.885, 0.9));
  }

  function addCart(cx, cz, yaw, r) {
    const add = mkAdd(M(cx, GY, cz, 0, yaw, 0));
    add('door', Box(2.5, 0.14, 1.28, 0, 0.96, 0));
    for (const s of [-1, 1]) add('timber', Box(2.5, 0.44, 0.08, 0, 1.24, s * 0.64));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('timber', Box(0.09, 0.5, 0.09, sx * 1.18, 1.2, sz * 0.6));
    for (const sx of [-1, 1]) add('timber', Bx(0.075, 0.075, 2.25, sx * 0.42, 0.74, 1.78, 0.13, 0, 0));
    for (const sx of [-0.82, 0.82]) {
      add('door', torusGeo(0.66, 0.075, 6, 20), M(sx, 0.72, -0.22, 0, Math.PI / 2, 0));
      for (let k = 0; k < 3; k++) add('timber', Bx(0.06, 1.28, 0.06, sx, 0.72, -0.22, k * Math.PI / 3, 0, 0));
      add('timber', cylGeo(0.13, 0.13, 0.24, 10), M(sx, 0.72, -0.22, 0, 0, Math.PI / 2));
    }
    // load
    add('door', cylGeo(0.3, 0.3, 0.82, 10, -0.62, 1.44, -0.05));
    add('door', cylGeo(0.3, 0.3, 0.82, 10, 0.1, 1.44, 0.08));
    add('door', Bx(0.58, 0.44, 0.58, 0.82, 1.25, 0, 0, 0.25, 0));
    add('cabbage', new THREE.IcosahedronGeometry(0.16, 1), M(0.82, 1.56, 0.02));
    add('pumpkin', new THREE.IcosahedronGeometry(0.15, 1), M(-0.92, 1.9, 0.02));
  }

  // market on the east flank of the square
  {
    const r = rng(88021);
    const rowA = [[60.5, -21, 'canvasRed'], [60.5, -11.4, 'canvasBlue'], [60.5, -1.8, 'canvasGreen']];
    const rowB = [[69.2, -16.2, 'canvasGreen'], [69.2, -6.6, 'canvasRed'], [69.2, 3.0, 'canvasBlue'], [69.2, 12.6, 'canvasRed']];
    for (const [sx, sz, cB] of [...rowA, ...rowB]) {
      addStall(sx, sz, -Math.PI / 2, cB, r); // facing west toward the cathedral
    }
    addCart(64.5, -27.5, 0.5, r);
    addCart(75.5, -1.5, -1.2, r);
    // loose barrels & crates cluster
    for (let k = 0; k < 4; k++) {
      tctx.add('door', cylGeo(0.32, 0.32, 0.88, 12), M(64.8 + (k % 2) * 0.72, GY + 0.44, 20.2 + (k >> 1) * 0.7));
      tctx.add('iron', torusGeo(0.33, 0.025, 5, 12), M(64.8 + (k % 2) * 0.72, GY + 0.26, 20.2 + (k >> 1) * 0.7, Math.PI / 2, 0, 0));
    }
  }

  /* ================================================================ */
  /*  Banners on the avenue and gate piers                             */
  /* ================================================================ */
  function bannerGeo() {
    const g = new THREE.PlaneGeometry(1.04, 3.5, 8, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const z = 0.085 * Math.sin(y * 1.9 + 0.6) + 0.045 * Math.sin(x * 3.1 + y * 1.7) + 0.03 * Math.sin(y * 4.6);
      p.setZ(i, z);
      p.setX(i, x * (1 - 0.04 * Math.sin(y * 1.3)));
    }
    g.computeVertexNormals();
    return g;
  }
  const bannerG = bannerGeo();

  function addBannerPole(x, z, yaw, flip, bucketName) {
    const base = M(x, GY, z, 0, yaw, 0, flip, 1, 1);
    const add = mkAdd(base);
    add('trim', cylGeo(0.24, 0.34, 0.5, 8, 0, 0.25, 0));
    add('iron', cylGeo(0.06, 0.085, 8.6, 10, 0, 4.8, 0));
    add('iron', Box(1.34, 0.05, 0.05, 0.64, 9.06, 0));
    add('iron', Box(1.34, 0.05, 0.05, 0.64, 5.52, 0));
    add('iron', Bx(0.035, 0.035, 0.9, 0.3, 9.5, 0, 0, 0, 0.9));
    add('gold', sphereGeo(0.11, 0, 9.18, 0, 10, 8));
    add('gold', coneGeo(0.07, 0.34, 6, 0, 9.48, 0));
    add(bucketName, bannerG, M(0.65, 7.29, 0.05));
  }
  // avenue poles (banners flank the processional way)
  for (const z of [98.5, 121.5]) {
    addBannerPole(14.9, z, 0, -1, 'bannerBlue');
    addBannerPole(-14.9, z, 0, 1, 'bannerBlue');
  }
  // gate piers at the plaza entrance with large burgundy banners
  for (const sx of [-1, 1]) {
    const x = sx * 14.5, z = 84.7;
    tctx.add('trim', Box(2.05, 0.9, 2.05), M(x, GY + 0.45, z));
    tctx.add('trim', Box(1.32, 3.6, 1.32), M(x, GY + 2.7, z));
    tctx.add('trim', Box(1.72, 0.26, 1.72), M(x, GY + 4.63, z));
    tctx.add('trim', Box(1.46, 0.2, 1.46), M(x, GY + 4.86, z));
    tctx.add('gold', sphereGeo(0.32, x, GY + 5.22, z, 12, 10));
    tctx.add('iron', cylGeo(0.05, 0.075, 4.9, 8), M(x, GY + 7.8, z));
    tctx.add('iron', Box(1.34, 0.05, 0.05), M(x - sx * 0.64, GY + 10.14, z));
    tctx.add('iron', Box(1.34, 0.05, 0.05), M(x - sx * 0.64, GY + 6.6, z));
    tctx.add('gold', sphereGeo(0.1, x, GY + 10.4, z, 10, 8));
    // banner: extends toward the avenue centre
    const flip = sx > 0 ? -1 : 1;
    const bm = M(x, 0, z, 0, 0, 0, flip, 1, 1);
    tctx.add('bannerRed', bannerG, mul(bm, M(0.65, GY + 8.37, 0.05)));
  }

  /* ================================================================ */
  /*  People                                                           */
  /* ================================================================ */
  const coatPtsLong = [[0.30, 0.15], [0.275, 0.52], [0.255, 0.92], [0.238, 1.2], [0.225, 1.38], [0.17, 1.47]];
  const coatPtsShort = [[0.285, 0.5], [0.26, 0.82], [0.242, 1.12], [0.226, 1.36], [0.17, 1.46]];
  const latheLong = new THREE.LatheGeometry(coatPtsLong.map(p => new THREE.Vector2(p[0], p[1])), 11);
  const latheShort = new THREE.LatheGeometry(coatPtsShort.map(p => new THREE.Vector2(p[0], p[1])), 11);
  const cloakNames = ['cloakUmber', 'cloakCharcoal', 'cloakIndigo', 'cloakOchre', 'cloakWine', 'cloakMoss', 'cloakCream'];
  const persons = [];
  function addPerson(x, z, yaw, r) {
    const s = 0.93 + r() * 0.15;
    const base = M(x, GY, z, 0, yaw, 0, s, s, s);
    const add = mkAdd(base);
    const longCoat = r() < 0.52;
    const cl = cloakNames[(r() * cloakNames.length) | 0];
    // legs & boots
    for (const sx of [-1, 1]) {
      add('legs', cylGeo(0.082, 0.07, 0.82, 6, sx * 0.105, 0.41, 0));
      add('legs', Box(0.2, 0.09, 0.32, sx * 0.105, 0.045, 0.04));
    }
    // coat / dress
    add(cl, longCoat ? latheLong : latheShort, M(0, 0, 0, 0, 0, 0, 1, 1, 0.74));
    // shoulders
    add(cl, sphereGeo(0.225, 0, 0, 0, 12, 8), M(0, 1.445, 0, 0, 0, 0, 1, 0.46, 0.74));
    // arms
    for (const sx of [-1, 1]) {
      add(cl, cylGeo(0.058, 0.078, 0.58, 6), M(sx * 0.275, 1.12, 0.02, 0.08, 0, -sx * 0.17));
    }
    // head + hair/hat
    add('skin', sphereGeo(0.103, 0, 0, 0, 10, 8), M(0, 1.615, 0.015, 0, 0, 0, 0.94, 1.08, 0.98));
    if (r() < 0.42) {
      add('hat', cylGeo(0.19, 0.205, 0.035, 12), M(0, 1.715, 0.01));
      add('hat', cylGeo(0.115, 0.13, 0.15, 12), M(0, 1.79, 0.01));
    } else {
      add('hat', sphereGeo(0.108, 0, 0, 0, 10, 8), M(0, 1.655, -0.005, 0, 0, 0, 1, 0.82, 1.02));
      if (r() < 0.4) add('hat', sphereGeo(0.1, 0, 0, 0, 8, 6), M(0, 1.56, -0.09, 0, 0, 0, 1.1, 1.3, 0.7));
    }
    persons.push({ x, z, yaw });
  }
  {
    const r = rng(60607);
    // around the fountain (facing it)
    for (const a of [8, 35, 58, 118, 148, 205, 232, 262, 305, 332]) {
      const rad = a * DEG, rr = 10.9 + (r() - 0.5) * 0.7;
      const px = FNT.x + Math.sin(rad) * rr, pz = FNT.z + Math.cos(rad) * rr;
      addPerson(px, pz, rad + Math.PI + (r() - 0.5) * 0.5, r);
      if (r() < 0.35) addPerson(px + 0.55, pz + 0.25, rad + Math.PI + 0.3, r);
    }
    // cathedral forecourt & steps
    for (const [px, pz, yw] of [[-4.2, 52.5, 0.2], [-3.2, 53.1, 0.4], [2.8, 50.6, -0.3], [4.1, 51.2, -0.1], [8.5, 49.5, -0.7], [-9.2, 49.8, 0.9], [0.6, 55.4, 3.0], [1.6, 55.9, 2.8]]) {
      addPerson(px, pz, yw, r);
    }
    // along the avenue (small groups)
    const groups = [
      [[2.2, 90.5, 0.15], [3.4, 90.9, 0.1]],
      [[-3.6, 96.4, 3.2], [-2.5, 96.9, 3.0], [-2.9, 97.7, 2.6]],
      [[6.2, 103.5, 0.2], [5.1, 104.0, 0.4]],
      [[-6.4, 111.5, 3.1], [-5.5, 111.9, 3.3]],
      [[1.4, 119.5, 0.05], [2.5, 120.0, 0.0]],
      [[7.6, 127.0, 3.2], [6.6, 127.4, 3.3]],
      [[-8.2, 129.2, 0.3], [-7.2, 129.6, 0.2]],
    ];
    for (const g of groups) for (const [px, pz, yw] of g) addPerson(px, pz, yw, r);
    // on the bridge
    for (const [px, pz, yw] of [[8.2, 136.5, 0.1], [9.1, 137.0, 0.2], [-7.2, 150.2, 3.1], [-6.2, 150.8, 3.3], [4.6, 157.6, 0.0], [5.7, 158.0, -0.1], [-9.0, 143.0, 3.0]]) {
      addPerson(px, pz, yw, r);
    }
    // market crowd
    for (const [px, pz, yw] of [[57.6, -18.5, -1.4], [57.4, -9.2, -1.7], [58.0, 0.6, -1.6], [58.2, 12.4, -1.2], [66.5, -13.6, 1.6], [66.8, -3.4, 1.4], [66.2, 6.6, 1.7], [66.6, 15.2, 1.5]]) {
      addPerson(px, pz, yw, r);
    }
    // riverside promenade
    for (const [px, pz, yw] of [[-34, 129.4, 1.5], [-33.1, 129.7, 1.7], [46.5, 129.3, -1.6], [47.6, 129.6, -1.5], [-56, 164.6, 1.5], [-55, 164.9, 1.4], [62, 164.4, -1.6]]) {
      addPerson(px, pz, yw, r);
    }
  }

  /* ================================================================ */
  /*  Bird flocks (instanced, animated)                                */
  /* ================================================================ */
  const BIRD_N = 34;
  let birds = null;
  const birdState = [];
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.24, -1.0, 0.26, -0.03, 0, 0, -0.18,
      0, 0, 0.24, 0, 0, -0.18, 1.0, 0.26, -0.03,
    ], 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x23262c, side: THREE.DoubleSide });
    birds = new THREE.InstancedMesh(g, mat, BIRD_N);
    birds.frustumCulled = false;
    birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const r = rng(70513);
    for (let i = 0; i < BIRD_N; i++) {
      const flock = i < 20 ? 0 : 1;
      birdState.push({
        flock,
        a0: r() * Math.PI * 2,
        rr: flock === 0 ? 58 + r() * 26 : 44 + r() * 20,
        y: flock === 0 ? 56 + r() * 20 : 26 + r() * 15,
        sp: (flock === 0 ? 0.05 + r() * 0.025 : 0.045 + r() * 0.02) * (flock === 0 ? 1 : -1),
        ph: r() * Math.PI * 2,
        fl: 5.2 + r() * 2.6,
        sc: 0.95 + r() * 0.55,
      });
    }
    group.add(birds);
  }
  const _dummy = new THREE.Object3D();

  /* ================================================================ */
  /*  Build bucket meshes and collect stats                            */
  /* ================================================================ */
  const townMeshes = [];
  const matOf = {};
  for (const [name, d] of Object.entries(defs)) {
    const b = buckets[name];
    if (!b.items.length) continue;
    const mesh = b.build(d.mat);
    mesh.name = 'Town_' + name;
    group.add(mesh);
    townMeshes.push(mesh);
    matOf[name] = d.mat;
  }
  let triCount = 0, vertCount = 0;
  for (const m of townMeshes) {
    const g = m.geometry;
    vertCount += g.attributes.position.count;
    triCount += (g.index ? g.index.count : g.attributes.position.count) / 3;
  }

  /* ================================================================ */
  /*  Night / day blending & animation                                 */
  /* ================================================================ */
  function setNight(t) {
    const L = (a, b) => a + (b - a) * t;
    winLitMat.color.setRGB(L(0.10, 2.35), L(0.125, 1.55), L(0.16, 0.76));
    winDarkMat.color.setRGB(L(0.055, 0.03), L(0.07, 0.045), L(0.095, 0.075));
    riverMat.color.setRGB(L(0.90, 0.32), L(0.96, 0.38), L(1.0, 0.48));
    if (FNT.mat) FNT.mat.color.copy(riverMat.color);
    jetMat.opacity = L(0.26, 0.13);
    // banners: sunlit cloth glow by day, dim at night
    for (const m of bannerMats) m.emissive.setScalar(L(0.30, 0.06));
  }

  function update(time, dt) {
    // water flow
    const rx = dt * 0.014;
    riverMaps[0].offset.x -= rx; riverMaps[0].offset.y += dt * 0.004;
    riverMaps[1].offset.x -= rx * 1.4; riverMaps[1].offset.y += dt * 0.006;
    const fm = FNT.maps;
    fm[0].offset.x += dt * 0.03; fm[0].offset.y += dt * 0.017;
    fm[1].offset.x += dt * 0.04; fm[1].offset.y += dt * 0.022;
    // birds
    if (birds) {
      for (let i = 0; i < BIRD_N; i++) {
        const b = birdState[i];
        const a = b.a0 + b.sp * time;
        const cx = b.flock === 0 ? -2 : 0, cz = b.flock === 0 ? -8 : 42;
        const x = cx + Math.cos(a) * b.rr;
        const z = cz + Math.sin(a) * b.rr;
        const y = b.y + Math.sin(time * 0.55 + b.ph) * 2.4;
        const yaw = b.sp > 0 ? -a : Math.PI - a;
        const flap = 0.3 + Math.abs(Math.sin(time * b.fl + b.ph)) * 1.15;
        _dummy.position.set(x, y, z);
        _dummy.rotation.set(0, yaw, Math.sin(a * 2.0 + b.ph) * 0.16);
        _dummy.scale.set(b.sc, flap * b.sc, b.sc);
        _dummy.updateMatrix();
        birds.setMatrixAt(i, _dummy.matrix);
      }
      birds.instanceMatrix.needsUpdate = true;
    }
  }
  // initialise birds pose
  update(0, 0);

  return {
    group,
    setNight,
    update,
    wetList,
    river: { mesh: river, y: RIVER.y, z0: RIVER.z0, z1: RIVER.z1, half: RIVER.half },
    fnt: { mesh: fntWaterMesh, x: FNT.x, z: FNT.z, y: GY + 1.19, r: 7.58 },
    birdsMesh: birds || null,
    waterBump: wTex.bump.image,
    stats: { triangles: Math.round(triCount), vertices: Math.round(vertCount), parts: partsCount, houses: HOUSES.length, meshes: townMeshes.length },
  };
}
