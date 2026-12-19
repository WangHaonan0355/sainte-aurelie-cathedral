import * as THREE from 'three';
import {
  M, mul, boxGeo, cylGeo, torusGeo, sphereGeo, coneGeo, pyramidGeo,
  pointedHole, pointedShape, pointedGlassGeo, archRingGeo, gableGeo, panelGeo,
  arcadeScreenGeo, archParams, circleHole, applyBoxUV,
} from './utils.js';
import {
  addWindow, addRose, addPortal, addStatue, addPinnacle, addSpire, addCross, addLucarne, addGargoyle,
} from './parts.js';

const Box = (w, h, d, x = 0, y = 0, z = 0) => boxGeo(w, h, d, x, y, z);
const GY = -0.34;

/* ================================================================== */
/*  Round defensive tower (used by the ramparts and the north gate)    */
/* ================================================================== */

export function buildRoundTower(ctx, x, z, r = 4.5, h = 15.5, roofH = 8.0, opt = {}) {
  const y0 = GY;
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(M(x, y0, z), m) : M(x, y0, z));
  // stepped plinth + shaft
  add('trim', cylGeo(r * 1.16, r * 1.2, 1.2, 20), M(0, 0.6, 0));
  add('trim', cylGeo(r * 1.04, r * 1.1, 0.34, 20), M(0, 1.36, 0));
  add('ashlar', new THREE.CylinderGeometry(r * 0.97, r * 1.05, h, 20, 1), M(0, h / 2 + 1.2, 0));
  // string courses
  for (const yy of [h * 0.32 + 1.2, h * 0.64 + 1.2]) add('trim', cylGeo(r * 1.0, r * 1.03, 0.26, 20), M(0, yy, 0));
  // arrow slits (four directions) + small dark lancets
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const x1 = Math.sin(a) * (r * 0.995), z1 = Math.cos(a) * (r * 0.995);
    add('dark', Box(0.32, 1.55, 0.12), M(x1, h * 0.55 + 1.2, z1, 0, a, 0));
    add('trim', Box(0.62, 0.16, 0.2), M(x1, h * 0.55 + 2.06, z1, 0, a, 0));
    const x2 = Math.sin(k * Math.PI / 2) * (r * 0.99), z2 = Math.cos(k * Math.PI / 2) * (r * 0.99);
    add('trim', Box(0.85, 2.3, 0.18), M(x2, h * 0.78 + 1.2, z2, 0, k * Math.PI / 2, 0));
    add('dark', Box(0.34, 1.55, 0.14), M(x2, h * 0.78 + 1.2, z2, 0, k * Math.PI / 2, 0));
  }
  // corbelled parapet gallery
  add('trim', cylGeo(r * 1.16, r * 0.97, 1.25, 20), M(0, h + 1.2 + 0.62, 0));
  add('trim', cylGeo(r * 1.22, r * 1.22, 0.3, 20), M(0, h + 1.2 + 1.34, 0));
  // machicolation corbels
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    add('trim', Box(0.42, 0.55, 0.55), M(Math.sin(a) * r * 1.02, h + 1.2 - 0.15, Math.cos(a) * r * 1.02, 0, a, 0));
  }
  // crenel merlons around the top
  const parapetY = h + 1.2 + 1.48;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    add('trim', Box(1.05, 0.85, 0.5), M(Math.sin(a) * r * 1.14, parapetY + 0.42, Math.cos(a) * r * 1.14, 0, a, 0));
  }
  // conical slate roof
  const roofBase = h + 1.2 + 1.52;
  add('roof', new THREE.ConeGeometry(r * 1.12, roofH, 16, 1), M(0, roofBase + roofH / 2, 0));
  add('copper', torusGeo(r * 1.1, 0.16, 8, 28), M(0, roofBase + 0.05, 0));
  // gold finial + pennant
  add('gold', sphereGeo(0.28, 0, roofBase + roofH + 0.12, 0, 10, 8));
  add('gold', coneGeo(0.11, 1.6, 6, 0, roofBase + roofH + 1.0, 0));
  if (opt.flag !== false) {
    const flagGeo = new THREE.PlaneGeometry(1.9, 1.05, 4, 1);
    const p = flagGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.1) * 0.16);
    flagGeo.computeVertexNormals();
    ctx.add('bannerBlue', flagGeo, M(x, y0 + roofBase + roofH + 1.35, z + 0.98, 0, 0, 0));
    // flagpole
    add('iron', cylGeo(0.05, 0.05, 2.4, 6), M(0, roofBase + roofH + 1.1, 0.0));
  }
  return { x, z, height: roofBase + roofH + 1.8 };
}

/* ================================================================== */
/*  1 · Beffroi Sainte-Aurélie  (62 m belfry + 21 m spire)             */
/* ================================================================== */

export function buildBeffroi(ctx, env, cx = 0, cz = 381) {
  const base = M(cx, GY, cz, 0, Math.PI, 0); // local +z = south, toward the Place
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
  const worldPt = (lx, ly, lz) => [cx - lx, GY + ly, cz - lz];
  const facePt = (yaw, lx, ly, lz) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return worldPt(lx * c + lz * s, ly, -lx * s + lz * c);
  };
  const HW = 6.8;

  /* ---- threshold & steps ---- */
  add('trim', Box(9.6, 0.2, 1.6, 0, 0.1, HW + 0.7));
  add('trim', Box(10.8, 0.16, 1.0, 0, 0.06, HW + 1.9));

  /* ---- storey I : open passage (0 .. 10.3) ---- */
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = M(0, 0, 0, 0, yaw, 0);
    const main = yaw === 0 || Math.abs(yaw) === Math.PI;
    if (main) {
      add('ashlar', panelGeo(13.6, 10.3, 1.5, [pointedHole(6.6, 0.06, 9.1, 0)], 16), mul(face, M(0, 0, HW - 1.5)));
      add('trim', archRingGeo(6.6, 9.04, 0.52, 0.42, 18), mul(face, M(0, 0.06, HW - 0.04)));
      add('trim', archRingGeo(7.64, 10.14, 0.3, 0.26, 18), mul(face, M(0, 0.06, HW - 0.07)));
      // jamb colonnettes & capitals
      for (const sx of [-1, 1]) {
        add('trim', cylGeo(0.15, 0.18, 5.6, 10), mul(face, M(sx * 4.02, 2.86, HW + 0.16)));
        add('trim', Box(0.46, 0.24, 0.46), mul(face, M(sx * 4.02, 0.24, HW + 0.16)));
        add('trim', Box(0.5, 0.22, 0.5), mul(face, M(sx * 4.02, 5.74, HW + 0.16)));
      }
      // door leaves swung open inward (timber, iron studs)
      for (const sx of [-1, 1]) {
        const leaf = mul(face, M(sx * 3.28, 0, HW - 1.8, 0, sx * 0.34, 0));
        ctx.add('door', Box(1.9, 6.2, 0.22), mul(base, mul(leaf, M(0.95, 3.1, 0))));
        for (let k = 0; k < 5; k++) ctx.add('iron', Box(0.14, 0.14, 0.14), mul(base, mul(leaf, M(0.3 + k * 1.5, 1.2 + (k % 2) * 2.4, 0.14))));
      }
    } else {
      // blind niche on the lateral faces with a dark recess + a modest stained light
      add('ashlar', panelGeo(13.6, 10.3, 1.5, [pointedHole(2.9, 2.5, 8.1, 0)], 14), mul(face, M(0, 0, HW - 1.5)));
      add('dark', pointedGlassGeo(3.0, 5.7), mul(face, M(0, 2.45, HW - 0.55)));
      add('trim', archRingGeo(2.9, 5.6, 0.34, 0.3, 14), mul(face, M(0, 2.5, HW - 0.05)));
      add('trim', Box(4.2, 0.42, 0.7), mul(face, M(0, 2.74, HW + 0.28)));
    }
    // corner quoins & vertical shafts
    for (const sx of [-1, 1]) {
      add('trim', cylGeo(0.22, 0.26, 9.6, 10), mul(face, M(sx * (HW - 0.32), 4.9, HW + 0.02)));
    }
  }
  // storey I cornice
  add('trim', Box(14.5, 0.36, 14.5, 0, 10.42, 0));
  add('trim', Box(13.9, 0.3, 13.9, 0, 10.8, 0));
  // corbel table
  for (let k = 0; k < 4; k++) {
    const yaw = k * Math.PI / 2;
    for (let t = -6; t <= 6; t += 1.0) {
      add('trim', Box(0.42, 0.34, 0.5), mul(M(0, 0, 0, 0, yaw, 0), M(t, 10.18, HW + 0.14)));
    }
  }

  /* ---- storey II : shaft with tall lancets (10.6 .. 25.0) ---- */
  add('ashlar', Box(12.0, 14.2, 12.0, 0, 17.8, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add('ashlar', Box(1.92, 14.2, 1.92, sx * 5.55, 17.8, sz * 5.55));
    add('trim', Box(2.16, 0.34, 2.16, sx * 5.55, 24.95, sz * 5.55));
    add('trim', Box(2.1, 0.3, 2.1, sx * 5.55, 15.1, sz * 5.55));
  }
  add('trim', Box(12.9, 0.28, 12.9, 0, 15.0, 0));
  add('trim', Box(12.9, 0.3, 12.9, 0, 24.55, 0));
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    for (const sx of [-1, 1]) {
      const [wx, wy, wz] = facePt(yaw, sx * 2.55, 16.2, 6.02);
      addWindow(ctx, wx, wy, wz, yaw + Math.PI, {
        w: 1.62, h: 5.7, type: 'two', glassBucket: (yaw === 0 ? 'glassB' : (sx > 0 ? 'glassA' : 'glassC')),
        border: 0.27, recess: 0.46, transom: 1.95, hood: true,
      });
      // tiny carved frieze below the sill
      add('trim', Box(1.3, 0.3, 0.32), mul(M(0, 0, 0, 0, yaw, 0), M(sx * 2.55, 15.72, 6.12)));
    }
    // central niche with a gilt "A" monogram plate
    add('trim', Box(1.05, 1.55, 0.3), mul(M(0, 0, 0, 0, yaw, 0), M(0, 22.5, 6.1)));
    add('gold', sphereGeo(0.26, 0, 0, 0, 12, 8), mul(M(0, 0, 0, 0, yaw, 0), M(0, 22.5, 6.32, 0, 0, 0, 1, 1, 0.42)));
  }
  add('trim', Box(13.4, 0.42, 13.4, 0, 25.2, 0));
  add('trim', Box(12.8, 0.28, 12.8, 0, 25.56, 0));

  /* ---- storey III : clock stage (25.4 .. 38.2) ---- */
  add('ashlar', Box(11.2, 12.6, 11.2, 0, 31.7, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add('trim', Box(1.55, 12.7, 1.55, sx * 5.1, 31.7, sz * 5.1));
    add('trim', Box(1.8, 0.34, 1.8, sx * 5.1, 38.0, sz * 5.1));
    add('trim', Box(1.75, 0.28, 1.75, sx * 5.1, 25.75, sz * 5.1));
  }
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = M(0, 0, 0, 0, yaw, 0);
    // clock dial
    add('clock', new THREE.CircleGeometry(3.08, 72), mul(face, M(0, 31.55, 5.63)));
    add('trim', torusGeo(3.18, 0.18, 8, 72), mul(face, M(0, 31.55, 5.66)));
    add('trim', torusGeo(3.5, 0.07, 6, 72), mul(face, M(0, 31.55, 5.6)));
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      add('gold', sphereGeo(0.115, 0, 0, 0, 8, 6), mul(face, M(Math.cos(a) * 3.34, 31.55 + Math.sin(a) * 3.34, 5.74)));
    }
    for (const sy of [-1, 1]) {
      add('gold', torusGeo(0.34, 0.07, 6, 20), mul(face, M(0, 31.55 + sy * 4.55, 5.63)));
      add('trim', sphereGeo(0.13, 0, 0, 0, 8, 6), mul(face, M(0, 31.55 + sy * 4.55, 5.63)));
      // flank rosettes
      for (const sx of [-1, 1]) {
        add('trim', torusGeo(0.3, 0.075, 6, 20), mul(face, M(sx * 4.15, 31.55 + sy * 4.55, 5.63)));
        add('gold', sphereGeo(0.12, 0, 0, 0, 8, 6), mul(face, M(sx * 4.15, 31.55 + sy * 4.55, 5.63)));
      }
    }
  }
  add('trim', Box(13.0, 0.4, 13.0, 0, 38.24, 0));
  add('trim', Box(12.4, 0.3, 12.4, 0, 38.6, 0));
  // statue niches on the four corners of the clock stage (small gilded saints would be too heavy: carved pinnacles)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add('trim', Box(0.72, 1.9, 0.72, sx * 5.1, 39.6, sz * 5.1));
    add('trim', coneGeo(0.55, 2.1, 4, sx * 5.1, 41.6, sz * 5.1, 0, Math.PI / 4, 0));
  }

  /* ---- storey IV : belfry (38.4 .. 52.4) ---- */
  const BY0 = 38.4, BH = 14.0, BW = 10.6, BR = 5.3, BT = 1.45;
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = M(0, 0, 0, 0, yaw, 0);
    const holes = [-3.25, 0, 3.25].map(cx => pointedHole(2.08, 3.2, 11.2, cx));
    add('ashlar', panelGeo(BW, BH, BT, holes, 14), mul(face, M(0, BY0, BR - BT)));
    for (const cx of [-3.25, 0, 3.25]) {
      add('trim', archRingGeo(2.08, 8.1, 0.27, 0.3, 14), mul(face, M(cx, BY0 + 3.2, BR - 0.04)));
      // dark interior + louvres
      add('dark', pointedGlassGeo(2.3, 8.4), mul(face, M(cx, BY0 + 3.1, BR - 1.1)));
      for (let k = 0; k < 8; k++) {
        add('wood', Box(1.88, 0.13, 0.62), mul(face, M(cx, BY0 + 3.95 + k * 0.78, BR - 0.82, -0.55, 0, 0)));
      }
      // central colonnette in the opening
      add('trim', cylGeo(0.1, 0.13, 2.55, 8), mul(face, M(cx, BY0 + 4.5, BR - 0.5)));
      add('trim', Box(0.3, 0.16, 0.3), mul(face, M(cx, BY0 + 3.24, BR - 0.5)));
    }
    // corner piers on this face
    for (const sx of [-1, 1]) {
      add('ashlar', Box(1.9, 14.1, 1.9), mul(face, M(sx * 5.0, BY0 + 7.05, 5.0)));
      add('trim', Box(2.1, 0.3, 2.1), mul(face, M(sx * 5.0, BY0 + 0.15, 5.0)));
      add('trim', Box(2.2, 0.36, 2.2), mul(face, M(sx * 5.0, BY0 + 13.9, 5.0)));
    }
    // corbel table under the cornice
    for (let t = -4.9; t <= 4.91; t += 0.82) {
      add('trim', Box(0.36, 0.32, 0.55), mul(face, M(t, BY0 + 13.55, BR + 0.14)));
    }
  }
  // inner dark core so louvres read as deep bell chamber
  add('dark', Box(7.9, 13.7, 7.9, 0, BY0 + 6.85, 0));
  add('trim', Box(12.3, 0.45, 12.3, 0, BY0 + BH + 0.2, 0));
  add('trim', Box(12.9, 0.32, 12.9, 0, BY0 + BH + 0.58, 0));

  /* ---- parapet, corner tourelles & crocket spire ---- */
  const PAR = BY0 + BH + 0.72;
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = M(0, 0, 0, 0, yaw, 0);
    for (let t = -4.6; t <= 4.61; t += 0.92) {
      add('trim', Box(0.52, 0.62, 0.46), mul(face, M(t, PAR + 0.31, 5.3)));
    }
    add('trim', Box(11.0, 0.16, 0.62), mul(face, M(0, PAR + 0.68, 5.3)));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tx = sx * 5.16, tz = sz * 5.16;
    const ty = 51.6;
    add('ashlar', new THREE.CylinderGeometry(1.22, 1.42, 7.4, 8), M(tx, ty + 3.7, tz));
    add('trim', cylGeo(1.5, 1.28, 0.32, 8), M(tx, ty + 0.2, tz));
    add('trim', cylGeo(1.36, 1.36, 0.26, 8), M(tx, ty + 4.2, tz));
    add('trim', cylGeo(1.5, 1.36, 0.3, 8), M(tx, ty + 7.42, tz));
    add('dark', Box(0.28, 1.3, 0.14), M(tx, ty + 5.6, tz + 1.32));
    add('roof', new THREE.ConeGeometry(1.56, 5.8, 8), M(tx, ty + 7.55 + 2.9, tz));
    add('gold', sphereGeo(0.17, 0, 0, 0, 8, 6), M(tx, ty + 7.55 + 5.9, tz));
    add('gold', coneGeo(0.07, 0.9, 5), M(tx, ty + 7.55 + 6.5, tz));
  }
  const spireY = 52.6;
  addSpire(ctx, {
    x: cx, y: GY + spireY, z: cz, radius: 4.45, height: 20.5, sides: 8, rotation: Math.PI / 8,
    crocketStart: 0.05, crocketEnd: 0.95, crocketStep: 1.15, crocketSize: 0.42,
    ribs: true, ribBucket: 'copper', ribRadius: 0.115, crocketBucket: 'roof',
  });
  add('trim', cylGeo(4.7, 4.95, 0.5, 16), M(0, spireY + 0.1, 0));
  // lucarnes on the four cardinal faces of the spire
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    const rr = 4.45 * (1 - (54.4 - spireY) / 20.5) - 1.02;
    const fx = cx + Math.sin(a) * rr, fz = cz + Math.cos(a) * rr;
    addLucarne(ctx, M(fx, GY + 54.4, fz, 0, a, 0), 1.42, 2.2, 1.68, 1.15);
  }
  // corner pinnacles around spire base
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [px, py, pz] = worldPt(sx * 4.5, spireY + 0.3, sz * 4.5);
    addPinnacle(ctx, px, py, pz, 0.9, 4.6, 0);
  }
  addCross(ctx, cx, GY + spireY + 20.5, cz, 1.45, 'gold', { rooster: true });

  /* ---- banners & lanterns flanking the passage ---- */
  if (env.addBannerPole) {
    env.addBannerPole(cx - 8.7, cz - 8.6, 0, 1.0);
    env.addBannerPole(cx + 8.7, cz - 8.6, 0, 1.0);
  }
  for (const sx of [-1, 1]) {
    const lx = cx + sx * 5.9, lz = cz - HW - 0.35;
    ctx.add('iron', Box(0.07, 0.07, 1.1), M(lx, GY + 5.5, lz, 0, 0, 0));
    ctx.add('iron', Box(0.36, 0.05, 0.36), M(lx, GY + 4.42, lz - 0.5));
    ctx.add('glow', Box(0.3, 0.48, 0.3), M(lx, GY + 4.66, lz - 0.5));
    ctx.add('iron', coneGeo(0.28, 0.26, 4), M(lx, GY + 5.0, lz - 0.5, 0, Math.PI / 4, 0));
  }

  return { name: 'Beffroi Sainte-Aurélie', x: cx, z: cz, height: 74.7, view: 'belfry' };
}

/* ================================================================== */
/*  2 · Grandes Halles  (iron & glass market hall)                     */
/* ================================================================== */

export function buildHalles(ctx, env, cx = -66, cz = 318) {
  const base = M(cx, GY, cz);
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
  const L = 48, W = 26;
  const HL = L / 2, HWd = W / 2;
  const eave = 8.5, ridge = 13.9;

  /* ---- podium & steps ---- */
  add('stoneHouse', Box(L + 2.6, 0.72, W + 2.6, 0, 0.36, 0));
  add('trim', Box(L + 3.0, 0.22, W + 3.0, 0, 0.11, 0));
  add('trim', Box(L + 3.2, 0.2, W + 3.2, 0, 0.74, 0));
  for (let k = 0; k < 3; k++) add('trim', Box(0.9, 0.22, 15.0 - k * 1.2, HL + 1.9 + k * 0.85, 0.32 - k * 0.22, 0));

  /* ---- masonry end walls with three open arcades + gables ---- */
  for (const end of [1, -1]) {
    const yaw = end > 0 ? Math.PI / 2 : -Math.PI / 2;
    const face = M(0, 0, 0, 0, yaw, 0);
    const zOff = end > 0 ? HL - 0.95 : -HL + 0.95;
    const zFace = end * 24.0;
    const holes = [-7.6, 0, 7.6].map(x => pointedHole(4.7, 1.0, 7.0, x));
    add('ashlar', panelGeo(W + 0.6, 8.2, 0.95, holes, 14), mul(face, M(0, 0.74, zOff)));
    for (const x of [-7.6, 0, 7.6]) {
      add('trim', archRingGeo(4.7, 6.9, 0.34, 0.3, 14), mul(face, M(x, 0.74 + 1.0, zOff + 0.92 + 0.02)));
    }
    // plinth and cornice
    add('trim', Box(W + 1.2, 0.8, 0.55), mul(face, M(0, 1.14, zOff + 0.7)));
    add('trim', Box(W + 1.0, 0.3, 0.7), mul(face, M(0, 9.05, zOff + 0.55)));
    // gable with circular oculus
    const gH = ridge - 9.0;
    add('ashlar', gableGeo(W + 0.6, gH, 0.95, circleHole(0, gH * 0.38, 1.78), 24), mul(face, M(0, 9.0, zOff)));
    // clock in the gable (both ends)
    add('clockSmall', new THREE.CircleGeometry(1.72, 56), mul(face, M(0, 9.0 + gH * 0.38, zFace + end * 0.06)));
    add('trim', torusGeo(1.8, 0.12, 8, 56), mul(face, M(0, 9.0 + gH * 0.38, zFace + end * 0.08)));
    // gable coping & finial
    for (const sx of [-1, 1]) {
      const slope = Math.hypot(HWd + 0.35, gH + 0.2);
      const ang = Math.atan2(gH + 0.2, HWd + 0.35);
      add('trim', Box(slope + 0.2, 0.22, 0.38), mul(face, M(sx * (HWd + 0.35) / 2, 9.0 + gH / 2 + 0.12, zFace + end * 0.04, 0, 0, sx * ang)));
    }
    add('gold', sphereGeo(0.26, 0, 0, 0, 10, 8), mul(face, M(0, 9.0 + gH + 0.42, zFace + end * 0.06)));
    add('iron', cylGeo(0.05, 0.05, 2.9, 6), mul(face, M(0, 9.0 + gH + 2.0, zFace + end * 0.06)));
    add('iron', Box(1.2, 0.08, 0.08), mul(face, M(0.25, 9.0 + gH + 2.9, zFace + end * 0.06)));
  }

  /* ---- long sides: low masonry wall + cast-iron arcade + lanterns ---- */
  for (const sz of [-1, 1]) {
    const zside = sz * HWd;
    // low base wall
    add('ashlar', Box(L, 2.05, 0.62, 0, 0.74 + 1.02, zside));
    add('trim', Box(L + 0.2, 0.24, 0.86, 0, 2.86, zside));
    add('trim', Box(L + 0.2, 0.26, 0.9, 0, 0.98, zside));
    // iron columns at the seven bay lines
    for (let k = 0; k <= 7; k++) {
      const x = -HL + k * (L / 7);
      add('iron', cylGeo(0.2, 0.3, 0.42, 12), M(x, 3.15, zside, 0, 0, 0));
      add('iron', new THREE.CylinderGeometry(0.19, 0.25, eave - 3.3, 14), M(x, 3.3 + (eave - 3.3) / 2, zside));
      add('trim', new THREE.CylinderGeometry(0.2, 0.21, 0.26, 12), M(x, 4.15, zside));
      add('iron', new THREE.CylinderGeometry(0.42, 0.24, 0.3, 12), M(x, 5.05, zside));
      add('iron', Box(0.72, 0.2, 0.72), M(x, eave - 0.1, zside));
      // curved consoles supporting the eave beam
      for (const sx of [-1, 1]) {
        add('iron', Box(1.5, 0.16, 0.22), M(x + sx * 0.72, eave - 0.58, zside, 0, 0, sx * 0.42));
        add('iron', Box(0.7, 0.12, 0.2), M(x + sx * 1.15, eave - 1.05, zside, 0, 0, sx * 0.95));
      }
      // spandrel arch brackets between capitals (decorative)
      if (k < 7) {
        const xm = x + (L / 7) / 2;
        add('iron', new THREE.TorusGeometry(1.85, 0.075, 6, 22, Math.PI * 0.72), M(xm, 6.6, zside, 0, 0, Math.PI * 0.14));
      }
    }
    // eave gutter
    add('iron', Box(L + 0.4, 0.24, 0.36, 0, eave + 0.08, sz * (HWd + 0.26)));
  }

  /* ---- timber/iron interior trusses (visible through the glass & arcades) ---- */
  for (let k = 0; k <= 7; k++) {
    const x = -HL + k * (L / 7);
    // tie beam & king post
    add('iron', Box(0.24, 0.34, W + 0.6, x, eave + 0.02, 0));
    add('iron', Box(0.22, ridge - eave - 0.1, 0.3, x, eave + (ridge - eave) / 2, 0));
    for (const sz of [-1, 1]) {
      const slope = Math.hypot(HWd, ridge - eave);
      const ang = Math.atan2(ridge - eave, HWd);
      add('iron', Box(0.2, 0.26, slope + 0.10), M(x, (eave + ridge) / 2 + 0.05, sz * HWd / 2, sz > 0 ? Math.PI + ang : -ang, 0, 0));
      // struts
      add('iron', Box(0.16, 0.2, 3.3), M(x, eave + 1.6, sz * 3.2, sz * -0.92, 0, 0));
    }
  }

  /* ---- roof: transparent glass slopes + iron glazing bars ---- */
  const rise = ridge - eave;
  const run = HWd + 0.35;
  const slopeLen = Math.hypot(run, rise);
  const roofAng = Math.atan2(rise, run);
  for (const sz of [-1, 1]) {
    const midY = (eave + ridge) / 2 + 0.12;
    const midZ = sz * run / 2;
    // glass plane (separate mesh: transparent, no shadows)
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.8, slopeLen + 0.15), env.glassRoofMat);
    glass.position.set(cx, GY + midY, cz + midZ);
    glass.rotation.x = -Math.PI / 2 - sz * roofAng * -1; // +z slope tilts by +? corrected below
    glass.rotation.x = sz > 0 ? -(Math.PI / 2 - roofAng) : (Math.PI / 2 - roofAng);
    glass.renderOrder = 2;
    env.group.add(glass);
    // glazing bars: rafters every 1.85 m + three purlins
    for (let k = 0; k <= 26; k++) {
      const x = -HL - 0.2 + k * (L + 0.4) / 26;
      add('iron', Box(0.1, 0.14, slopeLen + 0.06), M(x, midY + 0.04, midZ, sz > 0 ? Math.PI + roofAng : -roofAng, 0, 0));
    }
    for (const t of [0.22, 0.5, 0.78]) {
      add('iron', Box(L + 0.9, 0.12, 0.16), M(0, ridge - t * rise + 0.14, sz * t * run));
    }
  }
  // ridge bar, spiked cresting & gilded finials
  add('iron', Box(L + 0.9, 0.22, 0.34, 0, ridge + 0.2, 0));
  for (let k = 0; k <= 14; k++) {
    const x = -HL + k * (L / 14);
    add('iron', coneGeo(0.12, 0.95, 4), M(x, ridge + 0.78, 0));
    add('gold', sphereGeo(0.1, 0, 0, 0, 8, 6), M(x, ridge + 1.27, 0));
  }

  /* ---- interior market stalls, hanging lamps & floor ---- */
  add('stoneHouse', Box(L - 1.6, 0.12, W - 1.6, 0, 0.78, 0));
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const x = -18.5 + k * 7.4;
      const sx = x, szz = sz * 5.0;
      // stall counter & back shelf
      add('wood', Box(3.4, 1.02, 1.25, sx, 1.3, szz));
      add('trim', Box(3.55, 0.12, 1.4, sx, 1.87, szz));
      for (const q of [-1, 1]) add('timber', Box(0.14, 2.2, 0.14, sx + q * 1.62, 1.88, szz));
      add('timber', Box(3.6, 0.16, 0.14, sx, 3.02, szz));
      // striped awning
      const awn = sz > 0 ? 'awningRed' : 'awningBlue';
      add(awn, Box(3.8, 0.06, 1.75), M(sx, 3.16, szz - sz * 0.22, -sz * 0.42, 0, 0));
      // crates & produce
      for (let q = 0; q < 3; q++) {
        add('wood', Box(0.62, 0.4, 0.62), M(sx - 1.0 + q * 1.0, 2.12, szz + 0.1));
        add('terracotta', sphereGeo(0.19, sx - 1.0 + q * 1.0, 2.42, szz + 0.1, 8, 6));
      }
    }
  }
  for (const sz of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const x = -16 + k * 8;
      add('iron', cylGeo(0.045, 0.045, 2.2, 6), M(x, 7.6, sz * 3.4));
      add('iron', torusGeo(0.46, 0.055, 5, 20), M(x, 6.42, sz * 3.4));
      add('glow', sphereGeo(0.3, x, 6.12, sz * 3.4, 12, 8));
      add('iron', coneGeo(0.34, 0.28, 8), M(x, 6.62, sz * 3.4));
    }
  }
  // two big lantern posts flanking the east entrance
  for (const s of [-1, 1]) {
    const lx = cx + HL + 2.4, lz = cz + s * 7.6;
    ctx.add('iron', cylGeo(0.12, 0.18, 4.2, 10), M(lx, GY + 2.1, lz));
    ctx.add('iron', Box(0.7, 0.14, 0.7), M(lx, GY + 4.3, lz));
    ctx.add('glow', Box(0.42, 0.62, 0.42), M(lx, GY + 4.72, lz));
    ctx.add('iron', coneGeo(0.48, 0.42, 4), M(lx, GY + 5.22, lz, 0, Math.PI / 4, 0));
    ctx.add('iron', sphereGeo(0.1, lx, GY + 5.5, lz, 8, 6));
  }
  // hanging banner poles on the east gable
  if (env.addBannerPole) {
    env.addBannerPole(cx + HL + 3.2, cz - 10.6, Math.PI/2, 0.9);
    env.addBannerPole(cx + HL + 3.2, cz + 10.6, Math.PI/2, 0.9);
  }

  return { name: 'Grandes Halles', x: cx, z: cz, height: 15.6, view: 'halles' };
}

/* ================================================================== */
/*  3 · Abbaye Saint-Michel (abbey church + cloister)                  */
/* ================================================================== */

export function buildAbbey(ctx, env, x0 = 48, z0 = 326) {
  const base = M(x0, GY, z0, 0, -Math.PI / 2, 0); // local +z = west (front), local -z = east (into church)
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
  const W = 17, ROSE_Y = 21.2, ROSE_R = 2.86;

  /* ---- west facade: lower stage with portal ---- */
  add('ashlar', panelGeo(W, 14.6, 1.5, [pointedHole(4.7, 0.1, 8.0, 0)], 16), M(0, 0, -1.5));
  add('trim', Box(W + 1.3, 0.7, 2.1, 0, 0.35, -0.55));
  add('trim', Box(W + 1.0, 0.34, 2.3, 0, 14.56, -0.55));
  add('ashlar', panelGeo(W, 15.8, 1.5, [circleHole(0, 6.6, 2.5), pointedHole(1.72, 2.4, 11.2, -6.0), pointedHole(1.72, 2.4, 11.2, 6.0)], 18), M(0, 14.6, -1.5));
  add('trim', Box(W + 0.9, 0.32, 2.1, 0, 30.4, -0.55));
  // rose window & flanking lancets
  addRose(ctx, x0, GY + ROSE_Y, z0, -Math.PI / 2, ROSE_R, { bucket: 'roseMain', recess: 0.48 });
  for (const sx of [-1, 1]) {
    addWindow(ctx, x0, GY + 17.0, z0 + sx * 6.0, -Math.PI / 2, {
      w: 1.72, h: 8.8, type: 'two', glassBucket: sx > 0 ? 'glassA' : 'glassB', border: 0.27, recess: 0.42, transom: 2.3, hood: true,
    });
  }
  // deep portal
  addPortal(ctx, x0, z0, -Math.PI / 2, {
    w0: 3.5, h0: 6.2, layers: 3, b: 0.42, stepZ: 0.15, z0: 0.2,
    trumeauVariant: 'saint', trumeauScale: 1.8, figureVariant: 'saint', angelVariant: 'angel', tympanumRelief: true,
  });
  // blind arcade above the portal
  for (let k = -2; k <= 2; k++) {
    add('dark', pointedGlassGeo(1.45, 2.5), M(k * 2.62, 10.3, 0.015));
    add('trim', archRingGeo(1.45, 2.5, 0.16, 0.2, 12), M(k * 2.62, 10.3, 0.0));
    addStatue(ctx, x0 - 0.16, GY + 10.35, z0 + k * 2.62, -Math.PI / 2, 1.02, k === 0 ? 'bishop' : (k % 2 ? 'saint' : 'king'), { low: false, gold: false });
  }
  // gable, oculus & cross
  add('ashlar', gableGeo(W + 0.4, 5.8, 1.5, circleHole(0, 1.86, 1.26), 24), M(0, 30.4, -1.5));
  add('trim', gableGeo(W + 0.9, 6.1, 0.26, circleHole(0, 1.97, 1.44), 24), M(0, 30.36, -0.06));
  addRose(ctx, x0, GY + 32.28, z0, -Math.PI / 2, 1.38, { bucket: 'roseSmall', recess: 0.3 });
  addCross(ctx, x0, GY + 36.3, z0, 1.15, 'gold');
  // corner buttresses + pinnacles on the facade
  for (const sx of [-1, 1]) {
    add('ashlar', Box(1.9, 30.6, 2.3, sx * 7.65, 15.35, 0.15));
    add('trim', Box(2.2, 0.5, 2.5, sx * 7.65, 30.66, 0.15));
    addPinnacle(ctx, x0 - 0.15, GY + 30.8, z0 + sx * 7.65, 1.12, 5.9, 0);
    // stepped corner buttress below
    add('ashlar', Box(2.3, 4.2, 2.9, sx * 7.65, 2.1, 0.25));
  }

  /* ---- nave (5 bays) ---- */
  const bayL = 6.9, bays = 5, zStart = -1.5;
  const centres = [];
  for (let i = 0; i < bays; i++) centres.push(zStart - (i + 0.5) * bayL);
  for (let i = 0; i < bays; i++) {
    const zc = centres[i];
    const hole = [pointedHole(2.7, 11.0, 20.2, 0)];
    // +x wall
    add('ashlar', panelGeo(bayL + 0.02, 21.6, 0.95, hole, 14), mul(M(0, 0, zc), M(7.55, 0, 0, 0, Math.PI / 2, 0)));
    // -x wall
    add('ashlar', panelGeo(bayL + 0.02, 21.6, 0.95, hole, 14), mul(M(0, 0, zc), M(-7.55, 0, 0, 0, -Math.PI / 2, 0)));
    // windows on both sides (world coords)
    addWindow(ctx, x0 - zc, GY + 11.0, z0 + 8.5, 0, { w: 2.7, h: 9.2, type: 'two', glassBucket: ['glassA', 'glassB', 'glassC'][i % 3], border: 0.3, recess: 0.46, transom: 2.35, hood: true });
    addWindow(ctx, x0 - zc, GY + 11.0, z0 - 8.5, Math.PI, { w: 2.7, h: 9.2, type: 'two', glassBucket: ['glassC', 'glassA', 'glassB'][(i + 1) % 3], border: 0.3, recess: 0.46, transom: 2.35, hood: true });
  }
  // plinth, string course, buttresses + pinnacles
  for (const sx of [-1, 1]) {
    add('ashlar', Box(0.55, 1.25, 34.6, sx * 8.7, 0.62, -18.75));
    add('trim', Box(0.6, 0.3, 34.7, sx * 8.62, 21.1, -18.75));
    for (let k = 0; k <= bays; k++) {
      const zb = zStart - k * bayL;
      add('ashlar', Box(1.7, 20.9, 1.55, sx * 9.55, 10.45, zb));
      add('ashlar', Box(2.15, 5.2, 2.0, sx * 9.65, 2.6, zb));
      add('trim', Box(1.95, 0.28, 1.8, sx * 9.55, 20.98, zb));
      add('trim', Box(2.4, 0.32, 2.25, sx * 9.65, 5.28, zb));
      addPinnacle(ctx, x0 - zb, GY + 21.1, z0 + sx * 9.55, 1.06, 5.5, 0);
    }
  }
  // nave roof (ridge along local z)
  {
    const eaveY = 21.6, ridgeY = 28.4, run2 = 8.5 + 0.6, rise2 = ridgeY - eaveY;
    const sLen = Math.hypot(run2, rise2), ang = Math.atan2(rise2, run2);
    for (const sx of [-1, 1]) {
      add('roof', Box(sLen + 0.2, 0.3, 35.6), M(sx * run2 / 2, (eaveY + ridgeY) / 2, -18.7, 0, 0, -sx * ang));
    }
    add('trim', Box(0.34, 0.5, 35.4, 0, ridgeY + 0.28, -18.7));
  }

  /* ---- transept & crossing flèche ---- */
  const TZ = -18.8;
  for (const sx of [-1, 1]) {
    // arm volume
    add('ashlar', Box(7.3, 20.9, 8.6, sx * 12.15, 10.45, TZ));
    add('trim', Box(7.5, 0.34, 8.9, sx * 12.15, 21.02, TZ));
    add('trim', Box(8.0, 0.9, 9.0, sx * 12.15, 0.45, TZ));
    // end gable
    add('ashlar', gableGeo(8.6, 4.6, 1.1, circleHole(0, 1.55, 1.18), 24), mul(M(sx * 15.8, 0, TZ, 0, sx * Math.PI / 2, 0), M(0, 21.0, 0)));
    // end rose (small)
    addRose(ctx, x0 - TZ, GY + 22.6, z0 + sx * 16.93, sx > 0 ? 0 : Math.PI, 1.5, { bucket: 'roseSmall', recess: 0.4 });
    // blind lancet arcade under the transept rose (relieves the plain masonry)
    for (const szz of [-1.9, 0, 1.9]) {
      add('dark', pointedGlassGeo(1.15, 4.6), M(sx * 15.82, 9.2, TZ + szz, 0, sx * Math.PI / 2, 0));
      add('trim', archRingGeo(1.15, 4.6, 0.2, 0.22, 12), M(sx * 15.82, 9.2, TZ + szz, 0, sx * Math.PI / 2, 0));
      add('trim', Box(0.3, 0.22, 1.5), M(sx * 15.86, 9.02, TZ + szz));
    }
    add('trim', Box(0.34, 0.26, 8.8), M(sx * 15.86, 14.3, TZ));
    // arm roof (ridge along local x)
    const eaveY = 21.3, ridgeY = 25.6, run2 = 4.3 + 0.45, rise2 = ridgeY - eaveY;
    const sLen = Math.hypot(run2, rise2), ang = Math.atan2(rise2, run2);
    for (const szz of [-1, 1]) {
      add('roof', Box(7.4, 0.26, sLen + 0.15), M(sx * 12.2, (eaveY + ridgeY) / 2, TZ + szz * run2 / 2, szz > 0 ? ang : -ang, 0, 0));
    }
    // buttress corner pinnacles
    addPinnacle(ctx, x0 - (TZ + 3.9), GY + 21.2, z0 + sx * 15.82, 0.92, 4.8, 0);
    addPinnacle(ctx, x0 - (TZ - 3.9), GY + 21.2, z0 + sx * 15.82, 0.92, 4.8, 0);
  }
  // crossing tower + spire
  add('ashlar', Box(4.7, 8.6, 4.7, 0, 32.7, TZ));
  add('trim', Box(5.2, 0.4, 5.2, 0, 37.1, TZ));
  add('trim', Box(5.0, 0.3, 5.0, 0, 28.55, TZ));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add('ashlar', Box(0.75, 8.9, 0.75, sx * 2.1, 32.6, TZ + sz * 2.1));
    addPinnacle(ctx, x0 - (TZ + sz * 2.25), GY + 37.1, z0 + sx * 2.25, 0.72, 3.7, 0);
  }
  for (const k of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const fy = M(0, 33.6, TZ, 0, k, 0);
    // the side k=±π/2 point along local x -> world z; fine
    add('dark', pointedGlassGeo(1.15, 3.3), mul(fy, M(0, 0, 2.37)));
    add('trim', archRingGeo(1.15, 3.3, 0.18, 0.2, 10), mul(fy, M(0, 0, 2.36)));
  }
  addSpire(ctx, {
    x: x0 - TZ, y: GY + 37.4, z: z0, radius: 2.75, height: 14.0, sides: 8, rotation: Math.PI / 8,
    crocketStart: 0.07, crocketEnd: 0.94, crocketStep: 1.1, crocketSize: 0.3,
    ribs: true, ribBucket: 'copper', ribRadius: 0.075, crocketBucket: 'roof',
  });
  addCross(ctx, x0 - TZ, GY + 37.4 + 14.0, z0, 0.95, 'gold', { rooster: true });

  /* ---- apse & choir end ---- */
  {
    const aR = 6.9, aZ = -36.0;
    add('ashlar', new THREE.CylinderGeometry(aR, aR, 21.4, 22, 1, true, -Math.PI / 2, Math.PI), M(0, 10.7, aZ, 0, Math.PI, 0));
    add('trim', new THREE.CylinderGeometry(aR + 0.22, aR + 0.22, 0.36, 22, 1, true, -Math.PI / 2, Math.PI), M(0, 21.3, aZ, 0, Math.PI, 0));
    add('trim', new THREE.CylinderGeometry(aR + 0.2, aR + 0.28, 1.1, 22, 1, true, -Math.PI / 2, Math.PI), M(0, 0.55, aZ, 0, Math.PI, 0));
    // half-cone roof
    add('roof', new THREE.ConeGeometry(aR + 0.55, 8.8, 22, 1, true, -Math.PI / 2, Math.PI), M(0, 21.4 + 4.4, aZ, 0, Math.PI, 0));
    // apse windows
    for (const a of [-0.98, -0.49, 0, 0.49, 0.98]) {
      const wx = x0 + 36 + Math.cos(a) * (aR + 0.03), wz = z0 + Math.sin(a) * (aR + 0.03);
      addWindow(ctx, wx, GY + 11.2, wz, Math.atan2(Math.cos(a), Math.sin(a)), { w: 1.35, h: 6.6, type: 'one', glassBucket: ['glassB', 'glassA', 'glassC', 'glassA', 'glassB'][Math.round(a * 2) + 2], border: 0.25, recess: 0.36, transom: 1.8, hood: true });
    }
    // apse buttress ribs
    for (const a of [-1.25, -0.7, -0.24, 0.24, 0.7, 1.25]) {
      const wx = x0 + 36 + Math.cos(a) * (aR + 0.42), wz = z0 + Math.sin(a) * (aR + 0.42);
      ctx.add('ashlar', Box(0.9, 19.5, 1.1), M(wx, GY + 9.75, wz, 0, Math.atan2(Math.cos(a), Math.sin(a)), 0));
      addPinnacle(ctx, wx, GY + 19.5, wz, 0.8, 4.6, 0);
    }
  }

  /* ---- cloister (world coordinates) : x 61..91, z 334..364 ---- */
  {
    const ox0 = 61, ox1 = 91, oz0 = 334, oz1 = 364;
    const gx0 = 66, gx1 = 86, gz0 = 340, gz1 = 358;
    const fY = GY + 0.44;
    // gallery floors
    ctx.add('stoneHouse', Box(5, 0.14, 30, (ox0 + gx0) / 2, fY - 0.07, 349));
    ctx.add('stoneHouse', Box(5, 0.14, 30, (gx1 + ox1) / 2, fY - 0.07, 349));
    ctx.add('stoneHouse', Box(20, 0.14, 6, 76, fY - 0.07, (oz0 + gz0) / 2));
    ctx.add('stoneHouse', Box(20, 0.14, 6, 76, fY - 0.07, (gz1 + oz1) / 2));
    // outer walls
    const owH = 6.1;
    ctx.add('ashlar', Box(0.62, owH, 30.6, ox0, GY + owH / 2, 349));
    ctx.add('ashlar', Box(0.62, owH, 30.6, ox1, GY + owH / 2, 349));
    ctx.add('ashlar', Box(30.6, owH, 0.62, 76, GY + owH / 2, oz0));
    ctx.add('ashlar', Box(30.6, owH, 0.62, 76, GY + owH / 2, oz1));
    ctx.add('trim', Box(0.84, 0.24, 30.8, ox0, GY + owH + 0.08, 349));
    ctx.add('trim', Box(0.84, 0.24, 30.8, ox1, GY + owH + 0.08, 349));
    ctx.add('trim', Box(30.8, 0.24, 0.84, 76, GY + owH + 0.08, oz0));
    ctx.add('trim', Box(30.8, 0.24, 0.84, 76, GY + owH + 0.08, oz1));
    // lancet windows on the west outer wall (facing forecourt) & south wall
    for (const z of [343.5, 349, 354.5]) {
      addWindow(ctx, ox0 - 0.33, GY + 1.6, z, -Math.PI / 2, { w: 1.45, h: 3.0, type: 'two', glassBucket: 'glassB', border: 0.2, recess: 0.28, transom: 1.25, hood: false });
    }
    for (const xx of [69, 76, 83]) {
      addWindow(ctx, xx, GY + 1.6, oz1 + 0.33, 0, { w: 1.45, h: 3.0, type: 'two', glassBucket: 'glassC', border: 0.2, recess: 0.28, transom: 1.25, hood: false });
    }
    // inner arcade walls (with real openings)
    const AH = 3.62, AT = 0.46;
    // west gallery arcade, facing +x (garden side at x=66)
    ctx.add('ashlar', arcadeScreenGeo(18, AH, AT, 5, 1.92, 0.86, 2.62, 10), M(gx0 - AT, fY, 349, 0, Math.PI / 2, 0));
    // east gallery arcade, facing -x (garden side at x=86)
    ctx.add('ashlar', arcadeScreenGeo(18, AH, AT, 5, 1.92, 0.86, 2.62, 10), M(gx1 + AT, fY, 349, 0, -Math.PI / 2, 0));
    // north gallery arcade, facing +z (garden side at z=340)
    ctx.add('ashlar', arcadeScreenGeo(20, AH, AT, 5, 2.1, 0.86, 2.62, 10), M(76, fY, gz0 - AT));
    // south gallery arcade, facing -z (garden side at z=358)
    ctx.add('ashlar', arcadeScreenGeo(20, AH, AT, 5, 2.1, 0.86, 2.62, 10), M(76, fY, gz1 + AT, 0, Math.PI, 0));
    // arcade wall caps
    ctx.add('trim', Box(0.62, 0.18, 18.3, gx0 - 0.23, fY + AH + 0.08, 349));
    ctx.add('trim', Box(0.62, 0.18, 18.3, gx1 + 0.23, fY + AH + 0.08, 349));
    ctx.add('trim', Box(20.3, 0.18, 0.62, 76, fY + AH + 0.08, gz0 - 0.23));
    ctx.add('trim', Box(20.3, 0.18, 0.62, 76, fY + AH + 0.08, gz1 + 0.23));
    // colonnettes & capitals at the arcade piers
    for (const xx of [gx0 - 0.06, gx1 + 0.06]) {
      for (let k = 0; k <= 5; k++) {
        const z = 349 - 9 + k * 3.6;
        ctx.add('trim', cylGeo(0.11, 0.14, AH - 0.1, 8), M(xx, fY + AH / 2, z));
        ctx.add('trim', Box(0.32, 0.14, 0.32), M(xx, fY + 0.09, z));
        ctx.add('trim', Box(0.36, 0.15, 0.36), M(xx, fY + AH - 0.08, z));
      }
    }
    for (const zz of [gz0 - 0.06, gz1 + 0.06]) {
      for (let k = 0; k <= 5; k++) {
        const x = 76 - 10 + k * 4.0;
        ctx.add('trim', cylGeo(0.11, 0.14, AH - 0.1, 8), M(x, fY + AH / 2, zz));
        ctx.add('trim', Box(0.32, 0.14, 0.32), M(x, fY + 0.09, zz));
        ctx.add('trim', Box(0.36, 0.15, 0.36), M(x, fY + AH - 0.08, zz));
      }
    }
    // lean-to slate roofs over the four galleries
    {
      const lowY = GY + 4.02, hiY = GY + owH + 0.2, runH = 5.3, riseH = hiY - lowY;
      const sl = Math.hypot(runH, riseH) + 0.35, an = Math.atan2(riseH, runH);
      ctx.add('roof', Box(sl, 0.24, 30.9), M(ox0 + 2.55, (lowY + hiY) / 2, 349, 0, 0, -an));
      ctx.add('roof', Box(sl, 0.24, 30.9), M(ox1 - 2.55, (lowY + hiY) / 2, 349, 0, 0, an));
      ctx.add('roof', Box(30.9, 0.24, sl), M(76, (lowY + hiY) / 2, oz0 + 2.55, an, 0, 0));
      ctx.add('roof', Box(30.9, 0.24, sl), M(76, (lowY + hiY) / 2, oz1 - 2.55, -an, 0, 0));
      // wooden rafters visible at the eaves
      for (let k = 0; k <= 14; k++) {
        const z = 334.4 + k * 2.18;
        ctx.add('timber', Box(5.1, 0.14, 0.14), M(63.5, GY + 4.55, z, 0, 0, -an));
        ctx.add('timber', Box(5.1, 0.14, 0.14), M(88.5, GY + 4.55, z, 0, 0, an));
      }
    }
    // garden: lawn, cross paths, kerbs, fountain, cypresses
    ctx.add('lawn', Box(20, 0.16, 18), M(76, fY + 0.04, 349));
    ctx.add('trim', Box(20.6, 0.22, 0.42), M(76, fY + 0.08, gz0));
    ctx.add('trim', Box(20.6, 0.22, 0.42), M(76, fY + 0.08, gz1));
    ctx.add('trim', Box(0.42, 0.22, 18.4), M(gx0, fY + 0.08, 349));
    ctx.add('trim', Box(0.42, 0.22, 18.4), M(gx1, fY + 0.08, 349));
    ctx.add('stoneHouse', Box(2.2, 0.1, 18), M(76, fY + 0.14, 349));
    ctx.add('stoneHouse', Box(20, 0.1, 2.2), M(76, fY + 0.15, 349));
    // octagonal fountain
    ctx.add('trim', new THREE.CylinderGeometry(1.85, 1.95, 0.82, 8), M(76, fY + 0.5, 349));
    ctx.add('waterBlue', new THREE.CircleGeometry(1.6, 24), M(76, fY + 0.93, 349, -Math.PI / 2, 0, 0));
    ctx.add('trim', cylGeo(0.34, 0.46, 1.55, 10), M(76, fY + 1.6, 349));
    ctx.add('trim', new THREE.CylinderGeometry(1.02, 0.45, 0.32, 8), M(76, fY + 2.45, 349));
    ctx.add('gold', sphereGeo(0.2, 76, fY + 2.78, 349, 10, 8));
    ctx.add('gold', coneGeo(0.09, 0.85, 6, 76, fY + 3.3, 349));
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.add('trim', torusGeo(0.055, 0.02, 5, 10), M(76 + Math.cos(a) * 1.42, fY + 1.0, 349 + Math.sin(a) * 1.42, Math.PI / 2, 0, 0));
    }
    // cloister trees & benches
    if (env.addTree) {
      env.addTree(69.6, 343.2, 0.62, 1, 11.2);
      env.addTree(82.4, 343.2, 0.62, 1, 12.8);
      env.addTree(69.6, 354.8, 0.62, 1, 14.1);
      env.addTree(82.4, 354.8, 0.62, 1, 15.6);
    }
    for (const [bx, bz, by] of [[72, 341.2, 0], [80, 341.2, 0], [72, 356.8, 0], [80, 356.8, 0]]) {
      ctx.add('wood', Box(2.2, 0.16, 0.6), M(bx, fY + 0.55, bz));
      ctx.add('wood', Box(2.2, 0.5, 0.12), M(bx, fY + 0.8, bz - 0.28 * (bz < 349 ? -1 : 1)));
      for (const q of [-1, 1]) ctx.add('trim', Box(0.16, 0.55, 0.6), M(bx + q * 0.95, fY + 0.28, bz));
    }
    // abbey house on the south of the cloister
    env.addHouse(78, 366.6, Math.PI, 24, 11.2, { floors: 2, wall: 'stoneHouse', ground: 'stoneHouse', roofType: 'eaves', timber: false, rng: env.rng(9101), shutter: 'shutterGrey', lit: 0.3 });
  }

  /* ---- precinct wall & gate piers on the west forecourt ---- */
  {
    const wallH = 2.35;
    // north-south wall along x=34 with a gate gap z 320..332
    for (const [za, zb] of [[304, 319.5], [332.5, 372]]) {
      const len = zb - za, zc = (za + zb) / 2;
      ctx.add('ashlar', Box(0.6, wallH, len), M(34, GY + wallH / 2, zc));
      ctx.add('trim', Box(0.82, 0.2, len + 0.1), M(34, GY + wallH + 0.08, zc));
      for (let k = 0; k < Math.floor(len / 4); k++) {
        ctx.add('trim', Box(0.9, 3.1, 0.9), M(34, GY + 1.55, za + 1.2 + k * 4));
        ctx.add('gold', sphereGeo(0.16, 0, 0, 0, 8, 6), M(34, GY + 3.25, za + 1.2 + k * 4));
      }
    }
    for (const zz of [304, 372]) {
      ctx.add('ashlar', Box(62, wallH, 0.6), M(65, GY + wallH / 2, zz));
      ctx.add('trim', Box(62.1, 0.2, 0.82), M(65, GY + wallH + 0.08, zz));
    }
    // gate piers
    for (const zz of [319.5, 332.5]) {
      ctx.add('trim', Box(1.15, 3.9, 1.15), M(34, GY + 1.95, zz));
      ctx.add('trim', Box(1.4, 0.3, 1.4), M(34, GY + 4.05, zz));
      ctx.add('gold', sphereGeo(0.26, 34, GY + 4.5, zz, 10, 8));
      ctx.add('gold', coneGeo(0.11, 0.9, 6, 34, GY + 5.05, zz));
    }
    // iron gate leaves swung open
    for (const [zz, s] of [[319.5, 1], [332.5, -1]]) {
      ctx.add('iron', Box(0.08, 3.0, 6.2), M(34 + 0.15, GY + 1.7, zz + s * 3.4));
      for (let k = 0; k < 6; k++) ctx.add('iron', Box(0.06, 3.1, 0.06), M(34 + 0.2, GY + 1.72, zz + s * (0.6 + k * 1.15)));
      ctx.add('gold', sphereGeo(0.1, 0, 0, 0, 8, 6), M(34 + 0.2, GY + 3.3, zz + s * 6.4));
    }
  }

  return { name: 'Abbaye Saint-Michel', x: 76, z: 340, height: 52.9, view: 'abbey' };
}

/* ================================================================== */
/*  4 · Moulin de la Rivière (half-timbered watermill with live wheel) */
/* ================================================================== */

export function buildWatermill(ctx, env, cx = 116, cz = 126.5) {
  const base = M(cx, GY, cz);
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
  // stone ground floor & timber upper floor
  add('stoneHouse', Box(14.2, 4.0, 10.2, 0, 2.0, 0));
  add('trim', Box(14.8, 0.42, 10.8, 0, 4.08, 0));
  add('trim', Box(14.6, 0.6, 10.6, 0, 0.3, 0));
  add('wallCream', Box(14.6, 3.1, 10.6, 0, 5.8, 0));
  // timber frame on upper storey
  for (const sz of [-1, 1]) {
    add('timber', Box(14.9, 0.24, 0.2, 0, 4.36, sz * 5.32));
    add('timber', Box(14.9, 0.24, 0.2, 0, 7.28, sz * 5.32));
    for (let k = 0; k <= 7; k++) add('timber', Box(0.24, 3.0, 0.2, -7.2 + k * 2.06, 5.82, sz * 5.32));
  }
  for (const sx of [-1, 1]) {
    add('timber', Box(0.2, 0.24, 10.8, sx * 7.36, 4.36, 0));
    add('timber', Box(0.2, 0.24, 10.8, sx * 7.36, 7.28, 0));
    // diagonal braces on gable ends
    add('timber', Box(0.2, 4.3, 0.2), M(sx * 7.36, 5.8, -3.9, 0.52, 0, 0));
    add('timber', Box(0.2, 4.3, 0.2), M(sx * 7.36, 5.8, 3.9, -0.52, 0, 0));
  }
  // roof (ridge along x)
  {
    const eaveY = 7.3, ridgeY = 11.2, run2 = 5.3 + 0.55, rise2 = ridgeY - eaveY;
    const sLen = Math.hypot(run2, rise2), ang = Math.atan2(rise2, run2);
    for (const sz of [-1, 1]) add('roof', Box(15.9, 0.26, sLen + 0.2), M(0, (eaveY + ridgeY) / 2, sz * run2 / 2, sz > 0 ? ang : -ang, 0, 0));
    add('trim', Box(15.7, 0.34, 0.32, 0, ridgeY + 0.26, 0));
    // gable triangles
    add('wallCream', gableGeo(10.6, rise2, 0.3, circleHole(0, 1.35, 0.62), 18), M(-7.3, eaveY, 0, 0, -Math.PI / 2, 0));
    add('wallCream', gableGeo(10.6, rise2, 0.3, circleHole(0, 1.35, 0.62), 18), M(7.3, eaveY, 0, 0, Math.PI / 2, 0));
  }
  // windows & door
  for (const sz of [-1, 1]) {
    for (const x of [-5.2, -1.7, 1.8, 5.2]) {
      add('winDark', Box(1.15, 1.55, 0.08, x, 5.9, sz * 5.34));
      add('trim', Box(1.4, 0.14, 0.3, x, 5.08, sz * 5.4));
      add('trim', Box(1.34, 0.13, 0.24, x, 6.72, sz * 5.38));
      add('trim', Box(0.06, 1.55, 0.06, x, 5.9, sz * 5.38));
      add('trim', Box(1.15, 0.06, 0.06, x, 6.0, sz * 5.38));
      if (x !== -1.7) add(sz > 0 ? 'shutterRed' : 'shutterGreen', Box(0.52, 1.5, 0.05, x - 0.86, 5.9, sz * 5.37));
      if (x !== 1.8) add(sz > 0 ? 'shutterRed' : 'shutterGreen', Box(0.52, 1.5, 0.05, x + 0.86, 5.9, sz * 5.37));
    }
  }
  // ground-floor openings facing the quay (south, +z)
  add('door', Box(1.65, 2.8, 0.14, -3.6, 1.4, 5.14));
  add('trim', Box(2.05, 0.26, 0.32, -3.6, 2.92, 5.22));
  add('trim', Box(2.0, 0.34, 0.6, -3.6, 0.17, 5.4));
  add('winDark', Box(1.6, 1.55, 0.1, 0.5, 2.15, 5.13));
  add('trim', Box(1.86, 0.14, 0.32, 0.5, 1.32, 5.22));
  add('winDark', Box(1.6, 1.55, 0.1, 4.3, 2.15, 5.13));
  add('trim', Box(1.86, 0.14, 0.32, 4.3, 1.32, 5.22));
  // mill stone (visible outside) + hoist beam & pulley
  add('trim', new THREE.CylinderGeometry(1.15, 1.15, 0.4, 22), M(4.2, 2.3, 5.34, Math.PI / 2, 0, 0));
  add('trim', Box(0.2, 0.2, 2.2), M(1.9, 6.4, 6.1, 0, 0.4, 0));
  add('iron', cylGeo(0.05, 0.05, 1.2, 6), M(2.7, 5.7, 6.65));
  add('iron', torusGeo(0.22, 0.05, 6, 16), M(2.7, 4.95, 6.65));
  add('wood', Box(1.0, 0.8, 0.9), M(2.7, 4.2, 6.65));
  // chimney
  add('stoneHouse', Box(1.1, 2.7, 1.1, -4.6, 11.0, -2.2));
  add('trim', Box(1.3, 0.2, 1.3, -4.6, 12.35, -2.2));
  add('terracotta', cylGeo(0.18, 0.22, 0.55, 8, -4.8, 12.68, -2.2));
  add('terracotta', cylGeo(0.18, 0.22, 0.55, 8, -4.4, 12.68, -2.2));
  // stone race-wall & sluice into the river (toward +z)
  add('trim', Box(11, 1.5, 1.0, 0.2, 0.3, 6.6));
  add('ashlar', Box(0.9, 3.4, 3.2, -5.2, 1.3, 7.0));
  add('ashlar', Box(0.9, 3.4, 3.2, 5.2, 1.3, 7.0));
  add('timber', Box(2.0, 0.34, 4.6, 0, 5.42, 6.6, 0.16, 0, 0));

  /* ---- the great wheel: axle across the quay, driven by the current ---- */
  // timber trestle standing in the stream, carrying the spindle
  for (const sx of [-1, 1]) {
    add('trim', Box(1.0, 2.6, 1.0, sx * 2.55, -0.7, 7.9));
    add('trim', Box(1.25, 0.2, 1.25, sx * 2.55, 0.66, 7.9));
    add('timber', Box(0.3, 3.3, 0.3, sx * 2.55, 2.35, 7.9));
    add('timber', Box(0.24, 2.2, 0.24, sx * 2.55, 1.9, 6.85, 0.55, 0, 0));
    add('timber', Box(0.24, 2.2, 0.24, sx * 2.55, 1.9, 8.95, -0.55, 0, 0));
  }
  add('timber', Box(5.5, 0.34, 0.4, 0, 3.95, 7.9));
  add('iron', Box(5.6, 0.1, 0.5, 0, 4.15, 7.9));
  // flume (wooden trough on trestles) bringing water from the mill sluice to the wheel head
  add('timber', Box(1.3, 0.22, 4.8, 0, 5.42, 7.0, 0.12, 0, 0));
  add('timber', Box(0.16, 0.55, 4.8, -0.66, 5.66, 7.0, 0.12, 0, 0));
  add('timber', Box(0.16, 0.55, 4.8, 0.66, 5.66, 7.0, 0.12, 0, 0));
  add('waterBlue', Box(1.0, 0.06, 4.7, 0, 5.55, 7.0, 0.12, 0, 0));
  for (const zz of [5.0, 7.0, 9.0]) for (const sx of [-1, 1]) add('timber', Box(0.18, 1.4, 0.18, sx * 0.66, 4.88, zz));

  const wpos = new THREE.Vector3(cx, GY + 2.47, cz + 7.9);
  const mount = new THREE.Group();
  mount.position.copy(wpos);
  mount.rotation.y = Math.PI / 2;      // spindle along the quay normal (world Z)
  env.group.add(mount);
  const wheel = new THREE.Group();
  wheel.name = 'MillWheel';
  mount.add(wheel);
  const wood = env.materials.wood, iron = env.materials.iron;
  const R = 3.82, Wd = 1.9;
  for (const sx of [-Wd / 2, Wd / 2]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.19, 8, 44), wood);
    rim.rotation.y = Math.PI / 2; rim.position.x = sx; rim.castShadow = true; rim.receiveShadow = true; wheel.add(rim);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.6, 0.1, 6, 36), wood);
    inner.rotation.y = Math.PI / 2; inner.position.x = sx; inner.castShadow = true; wheel.add(inner);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.1, R * 1.98, 0.14), wood);
    spoke.rotation.x = a; spoke.castShadow = true; wheel.add(spoke);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(Wd + 0.18, 0.96, 0.12), wood);
    pad.position.set(0, Math.cos(a) * (R + 0.12), Math.sin(a) * (R + 0.12));
    pad.rotation.x = a; pad.castShadow = true; wheel.add(pad);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, R * 0.72, 0.1), wood);
    brace.position.set(Wd / 2 + 0.02, Math.cos(a + 0.32) * R * 0.55, Math.sin(a + 0.32) * R * 0.55);
    brace.rotation.x = a + 0.32; brace.castShadow = true; wheel.add(brace);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, Wd + 0.6, 14), wood);
  hub.rotation.z = Math.PI / 2; hub.castShadow = true; wheel.add(hub);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 7.4, 10), iron);
  axle.rotation.z = Math.PI / 2; axle.position.x = 1.0; wheel.add(axle);
  for (let k = 0; k < 8; k++) { // iron rim bands
    const a = (k / 8) * Math.PI * 2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.5), iron);
    band.position.set(Wd / 2 + 0.1, Math.cos(a) * R, Math.sin(a) * R); band.rotation.x = a; wheel.add(band);
  }
  env.animated.push((t, dt) => { wheel.rotation.x -= dt * 0.42; });

  return { name: 'Moulin de la Rivière', x: cx, z: cz, height: 13.4, view: 'mill' };
}

/* ================================================================== */
/*  5 · Porte du Nord (north gate of the new enceinte)                 */
/* ================================================================== */

export function buildNorthGate(ctx, env, gz = 404) {
  const W = 30, H = 13.2, T = 2.7;
  const holes = [pointedHole(11.4, 0.05, 10.9, 0)];
  // gate wall (both faces visible)
  ctx.add('ashlar', panelGeo(W, H, T, holes, 18), M(0, GY, gz - T / 2));
  // arch orders on both faces
  for (const s of [-1, 1]) {
    const zf = gz + s * (T / 2 + 0.01);
    const yaw = s > 0 ? 0 : Math.PI;
    const face = M(0, 0, zf, 0, yaw, 0);
    ctx.add('trim', archRingGeo(11.4, 10.85, 0.62, 0.42, 18), mul(face, M(0, GY, 0)));
    ctx.add('trim', archRingGeo(12.64, 12.16, 0.3, 0.26, 18), mul(face, M(0, GY, 0)));
    // pilasters & string course
    for (const sx of [-1, 1]) ctx.add('ashlar', Box(2.1, H + 0.5, 0.9), mul(face, M(sx * 10.7, GY + (H + 0.5) / 2, 0)));
    ctx.add('trim', Box(W + 0.5, 0.36, 0.8), mul(face, M(0, GY + 8.7, 0)));
    // keystone cartouche
    ctx.add('trim', Box(0.9, 1.15, 0.5), mul(face, M(0, GY + 11.35, 0)));
    ctx.add('gold', sphereGeo(0.3, 0, 0, 0, 12, 8), mul(face, M(0, GY + 11.35, 0.36, 0, 0, 0, 1, 1, 0.4)));
    // lanterns
    for (const sx of [-1, 1]) {
      ctx.add('iron', Box(0.07, 0.07, 1.2), mul(face, M(sx * 7.9, GY + 6.9, 0.6)));
      ctx.add('glow', Box(0.34, 0.52, 0.34), mul(face, M(sx * 7.9, GY + 6.0, 1.0)));
      ctx.add('iron', Box(0.42, 0.06, 0.42), mul(face, M(sx * 7.9, GY + 6.32, 1.0)));
      ctx.add('iron', coneGeo(0.32, 0.3, 4), mul(face, M(sx * 7.9, GY + 6.62, 1.0, 0, Math.PI / 4, 0)));
    }
  }
  // parapet + crenellations
  ctx.add('trim', Box(W + 0.6, 0.42, T + 0.7), M(0, GY + H + 0.16, gz));
  for (const sz of [-1, 1]) {
    for (let x = -W / 2 + 1.2; x <= W / 2 - 1.0; x += 2.25) {
      if (Math.abs(x) < 7.2) continue;
      ctx.add('trim', Box(1.25, 1.0, 0.7), M(x, GY + H + 0.85, gz + sz * (T / 2 + 0.05)));
    }
  }
  // raised portcullis teeth
  for (let px = -4.4; px <= 4.45; px += 0.8) {
    ctx.add('iron', Box(0.12, 3.2, 0.12), M(px, GY + 9.05, gz));
    ctx.add('iron', coneGeo(0.09, 0.38, 4), M(px, GY + 7.25, gz, Math.PI, 0, 0));
  }
  for (const py of [8.1, 8.9, 9.7]) ctx.add('iron', Box(9.2, 0.11, 0.12), M(0, GY + py, gz));
  // open timber gate leaves
  for (const s of [-1, 1]) {
    const leaf = mul(M(0, GY, gz - T / 2 - 0.55, 0, s * (0.36 + Math.PI * 0.5 * 0), 0), M(s * 5.9, 0, 0));
    ctx.add('door', Box(4.3, 8.2, 0.3), mul(M(0, GY, gz - T / 2 - 0.6), M(s * 3.1, 4.1, s * -1.0, 0, s * 0.42, 0)));
    for (let k = 0; k < 4; k++) ctx.add('iron', Box(3.8, 0.16, 0.12), mul(M(0, GY, gz - T / 2 - 0.6), M(s * 3.1, 1.4 + k * 1.9, s * -1.0 + 0.2, 0, s * 0.42, 0)));
  }
  // twin towers both sides
  const towers = [];
  for (const sx of [-1, 1]) {
    towers.push(buildRoundTower(ctx, sx * 16.6, gz, 4.8, 16.5, 8.6));
  }
  // banners on the towers
  if (env.addBannerPole) {
    env.addBannerPole(-7.2, gz - 3.2, 0, 1.05);
    env.addBannerPole(7.2, gz - 3.2, 0, 1.05);
  }
  return { name: 'Porte du Nord', x: 0, z: gz, height: 28.3, view: 'gate' };
}

/* ================================================================== */
/*  6 · Moulin à vent — the hill windmill (live sails)                 */
/* ================================================================== */

export function buildWindmill(ctx, env, cx = 132, cz = 437, yb = 5.2) {
  const y0 = GY + yb;
  const base = M(cx, y0, cz);
  const add = (b, geo, m) => ctx.add(b, geo, m ? mul(base, m) : base);
  // stone podium & tapered octagonal tower
  add('trim', cylGeo(5.2, 5.6, 1.2, 8), M(0, 0.6, 0));
  add('trim', cylGeo(4.6, 5.0, 0.35, 8), M(0, 1.35, 0));
  add('ashlar', new THREE.CylinderGeometry(2.9, 4.2, 13.0, 8, 1), M(0, 7.1, 0));
  for (const yy of [4.2, 9.6]) add('trim', cylGeo(3.55 - (yy - 4) * 0.065, 3.65 - (yy - 4) * 0.065, 0.3, 8), M(0, yy, 0));
  // gallery & railing around the tower (at 8.2 m)
  const gy = 8.1;
  add('trim', new THREE.CylinderGeometry(4.9, 4.2, 0.32, 8), M(0, gy, 0));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    add('timber', Box(0.16, 1.15, 0.16), M(Math.sin(a) * 4.55, gy + 0.75, Math.cos(a) * 4.55));
    // railing bars between posts
    const a2 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const mx = (Math.sin(a) + Math.sin(a2)) / 2 * 4.55, mz = (Math.cos(a) + Math.cos(a2)) / 2 * 4.55;
    const len = Math.hypot(Math.sin(a2) - Math.sin(a), Math.cos(a2) - Math.cos(a)) * 4.55;
    add('timber', Box(0.08, 0.1, len), M(mx, gy + 1.28, mz, 0, (a + a2) / 2, 0));
    add('timber', Box(0.08, 0.1, len), M(mx, gy + 0.7, mz, 0, (a + a2) / 2, 0));
  }
  // door & small windows
  add('door', Box(1.35, 2.4, 0.16), M(0, 2.6, 4.02));
  add('trim', Box(1.7, 0.22, 0.34), M(0, 3.86, 4.1));
  add('trim', Box(1.9, 0.4, 0.7), M(0, 1.4, 4.3));
  add('winDark', Box(0.8, 1.15, 0.1), M(0, 11.2, -2.94));
  add('winDark', Box(0.8, 1.15, 0.1), M(0, 5.9, -3.62));
  // cap (slate) + finial
  add('roof', new THREE.ConeGeometry(4.1, 4.6, 8, 1), M(0, 13.6 + 2.3, 0));
  add('trim', new THREE.CylinderGeometry(4.35, 4.35, 0.28, 8), M(0, 13.65, 0));
  add('gold', sphereGeo(0.24, 0, 18.5, 0, 10, 8));
  add('gold', coneGeo(0.09, 1.1, 6, 0, 19.2, 0));

  // rotating sails facing south-west (toward the town)
  const mount = new THREE.Group();
  mount.position.set(cx - 2.1, y0 + 12.4, cz - 2.1);
  mount.rotation.y = Math.PI * 1.25; // face south-west (toward the town)
  env.group.add(mount);
  const sails = new THREE.Group();
  sails.name = 'WindmillSails';
  mount.add(sails);
  const wood = env.materials.wood, iron = env.materials.iron;
  const cloth = env.materials.cloth.clone(); cloth.side = THREE.DoubleSide;
  // hub & wind shaft
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.1, 10), wood);
  hub.rotation.x = Math.PI / 2; hub.castShadow = true; sails.add(hub);
  const shaftM = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8.2, 8), iron);
  shaftM.rotation.x = Math.PI / 2; shaftM.position.z = -4.2; mount.add(shaftM);
  for (let k = 0; k < 4; k++) {
    const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2; sails.add(arm);
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 11.0, 0.2), wood);
    spar.position.y = 5.6; spar.castShadow = true; arm.add(spar);
    // sail frame on the right of the spar
    for (const xx of [0.22, 1.85]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 8.0, 0.1), wood);
      rail.position.set(xx, 7.2, 0); arm.add(rail);
    }
    for (let j = 0; j < 7; j++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, 0.09), wood);
      bar.position.set(1.04, 3.4 + j * 1.27, 0.02); arm.add(bar);
    }
    // canvas sail (slightly billowed)
    const sg = new THREE.PlaneGeometry(1.48, 7.5, 4, 6);
    const sp = sg.attributes.position;
    for (let v = 0; v < sp.count; v++) sp.setZ(v, Math.sin((sp.getY(v) + 3.75) * 0.75) * 0.13 + 0.06);
    sg.computeVertexNormals();
    const sailM = new THREE.Mesh(sg, cloth);
    sailM.position.set(1.05, 7.25, 0.08); sailM.castShadow = true; arm.add(sailM);
  }
  env.animated.push((t, dt) => { sails.rotation.z += dt * 0.55; });
  return { name: 'Moulin à vent', x: cx, z: cz, height: yb + 20.3, view: 'windmill' };
}
