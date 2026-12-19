import * as THREE from 'three';
import {
  M, mul, mergeParts,
  pointedContour, pointedHole, pointedShape, pointedGlassGeo, archRingGeo, panelGeo,
  archParams, boxGeo, cylGeo, torusGeo, sphereGeo, coneGeo, pyramidGeo, drumGeo,
  circleHole, gableGeo, arcadeScreenGeo,
} from './utils.js';
import { buildStatueGeo } from './statues.js';

const Box = (w, h, d, x = 0, y = 0, z = 0) => boxGeo(w, h, d, x, y, z);

/** Full window (glass, carved surround, tracery, sill).
 *  origin (x, baseY, z) = bottom-centre of opening ON the outer wall face; +Z = outward. */
export function addWindow(ctx, x, baseY, z, yaw, opts) {
  const {
    w, h, type = 'two', glassBucket = 'glassA', border = 0.3, recess = 0.45,
    transom = null, hood = true,
  } = opts;
  const base = M(x, baseY, z, 0, yaw, 0);
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(base, local));

  // glass
  add(glassBucket, pointedGlassGeo(w, h), M(0, 0, -recess));

  // carved surround + outer hood mould
  add('trim', archRingGeo(w, h, border, 0.34, 12), M(0, 0, -0.07));
  if (hood) add('trim', archRingGeo(w + 2 * border, h + 1.15 * border, border * 0.42, 0.24, 12), M(0, 0, -0.14));
  // sill
  add('trim', Box(w + 2 * border + 0.34, 0.17, border * 2.0, 0, -0.25, border * 0.74));

  const { rise, spring } = archParams(w, h);
  const zC = -recess + 0.22;
  const zD = 0.22;
  const mullH = spring + 0.28;
  const tb = (bw, bh, x0, y0, rz = 0) =>
    add('trim', new THREE.BoxGeometry(bw, bh, zD), M(x0, y0, zC, 0, 0, rz));

  if (type === 'four') {
    for (const mx of [-w / 4, 0, w / 4]) tb(0.13, mullH, mx, mullH / 2);
  } else if (type === 'two') {
    tb(0.13, mullH, 0, mullH / 2);
  } else if (type === 'three') {
    for (const mx of [-w / 6, w / 6]) tb(0.13, mullH, mx, mullH / 2);
  }

  if (type !== 'one') {
    const yT = transom ?? Math.min(2.15, spring * 0.52);
    tb(w * 0.985, 0.12, 0, yT);
  }
  // head tracery
  const R = Math.min(w * (type === 'four' ? 0.2 : type === 'three' ? 0.21 : type === 'two' ? 0.215 : 0.22), rise * 0.42);
  const cy = spring + rise * 0.45;
  // proper spokes for oculus
  const zT = zC - 0.005;
  add('trim', torusGeo(R, Math.max(0.062, R * 0.085), 6, 24), M(0, cy, zT));
  add('trim', torusGeo(R * 0.22, R * 0.07, 5, 14), M(0, cy, zT));
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const px = Math.cos(a) * R * 0.46, py = cy + Math.sin(a) * R * 0.46;
    add('trim', new THREE.TorusGeometry(R * 0.30, R * 0.065, 5, 16), M(px, py, zT, 0, 0, a, 1.25, 0.95, 1));
    const b = k * Math.PI / 2;
    const len = R * 0.98;
    add('trim', new THREE.BoxGeometry(len, Math.max(0.06, R * 0.075), 0.19),
      M(Math.cos(b) * len * 0.495, cy + Math.sin(b) * len * 0.495, zT - 0.01, 0, 0, b));
  }
  // tiny trefoil spandrels beside the oculus
  if (type === 'four') {
    for (const s of [-1, 1]) {
      add('trim', torusGeo(R * 0.30, R * 0.06, 5, 14), M(s * w * 0.36, cy - R * 0.28, zT));
    }
  }
}

/* ================================================================== */
/*  Rose window assembly                                               */
/* ================================================================== */

export function addRose(ctx, cx, cy, cz, yaw, R, opts = {}) {
  const { bucket = 'roseMain', recess = 0.48, glowRing = 0 } = opts;
  const base = M(cx, cy, cz, 0, yaw, 0);
  const add = (b, geo, local) => ctx.add(b, geo, mul(base, local));

  // glass disc
  add(bucket, new THREE.CircleGeometry(R, 72), M(0, 0, -recess));

  // outer carved archivolts (in front of the wall face)
  add('trim', torusGeo(R + 0.16, 0.23, 8, 64), M(0, 0, 0.02));
  add('trim', torusGeo(R + 0.46, 0.075, 6, 72), M(0, 0, 0.19));
  const studs = 36;
  for (let k = 0; k < studs; k++) {
    const a = (k / studs) * Math.PI * 2;
    add('trim', sphereGeo(0.105, 0, 0, 0, 8, 6), M(Math.cos(a) * (R + 0.46), Math.sin(a) * (R + 0.46), 0.24));
  }
  // inner frame ring
  add('trim', torusGeo(R + 0.01, 0.095, 6, 64), M(0, 0, -0.12));
  // structural tracery rings
  const zT = -0.16;
  add('trim', torusGeo(R * 0.40, 0.085, 6, 44), M(0, 0, zT));
  add('trim', torusGeo(R * 0.14, 0.075, 6, 26), M(0, 0, zT));
  add('trim', torusGeo(R * 0.945, R * 0.028, 5, 60), M(0, 0, zT));
  // 12 main radial spokes
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI * 2 / 12;
    const r0 = R * 0.145, r1 = R * 0.97, len = r1 - r0, rc = (r0 + r1) / 2;
    add('trim', new THREE.BoxGeometry(len, Math.max(0.07, R * 0.052), 0.21),
      M(Math.cos(a) * rc, Math.sin(a) * rc, zT, 0, 0, a));
  }
  // 12 outer petals
  for (let k = 0; k < 12; k++) {
    const a = (k + 0.5) * Math.PI * 2 / 12;
    const rc = R * 0.70;
    const g = new THREE.TorusGeometry(R * 0.142, R * 0.036, 6, 26);
    add('trim', g, M(Math.cos(a) * rc, Math.sin(a) * rc, zT, 0, 0, a, 1.30, 0.95, 1));
    // inner trefoil bead
    const gb = new THREE.TorusGeometry(R * 0.052, R * 0.026, 5, 14);
    add('trim', gb, M(Math.cos(a) * R * 0.70, Math.sin(a) * R * 0.70, zT, 0, 0, a, 1.15, 0.95, 1));
  }
  // 12 inner petals
  for (let k = 0; k < 12; k++) {
    const a = (k + 0.5) * Math.PI * 2 / 12;
    const rc = R * 0.272;
    const g = new THREE.TorusGeometry(R * 0.072, R * 0.027, 5, 18);
    add('trim', g, M(Math.cos(a) * rc, Math.sin(a) * rc, zT, 0, 0, a, 1.28, 0.92, 1));
  }
  // hub boss
  add('gold', sphereGeo(R * 0.065, 0, 0, 0, 10, 8), M(0, 0, -0.04, 0, 0, 0, 1, 1, 0.45));
  if (glowRing) add('trim', torusGeo(R + 0.82, 0.08, 6, 72), M(0, 0, 0.12));
}

/* ================================================================== */
/*  Statues (canonical height ~1.0, facing +Z)                         */
/* ================================================================== */

let _statueLib = null, _statueLo = null;
function getStatueLib() {
  if (!_statueLib) {
    _statueLib = {};
    for (const v of ['king', 'saint', 'bishop', 'angel', 'madonna']) _statueLib[v] = buildStatueGeo(v, false);
  }
  return _statueLib;
}
function getStatueLowLib() {
  if (!_statueLo) {
    _statueLo = {};
    for (const v of ['king', 'saint', 'bishop', 'angel', 'madonna']) _statueLo[v] = buildStatueGeo(v, true);
  }
  return _statueLo;
}

export function addStatue(ctx, x, y, z, yaw, scale, variant = 'king', opts = {}) {
  const low = opts.low !== undefined ? opts.low : scale < 1.2;
  const libs = low ? getStatueLowLib() : getStatueLib();
  const lib = libs[variant] || libs.king;
  const base = M(x, y, z, 0, yaw, 0, scale, scale, scale);
  ctx.add('trim', lib.stone, base);
  if (lib.gold && opts.gold !== false) ctx.add('gold', lib.gold, base);
}

/** High-relief figure embedded in a tympanum. Frame: matrix placing canonical bottom-centre at origin. */
export function addReliefFigure(ctx, frame, x, y, z, scale, variant = 'saint') {
  const libs = getStatueLowLib();
  const lib = libs[variant] || libs.saint;
  const m = mul(frame, M(x, y, z, 0, 0, 0, scale, scale, scale * 0.52));
  ctx.add('trim', lib.stone, m);
  if (lib.gold) ctx.add('gold', lib.gold, m);
}

/* ================================================================== */
/*  Portals                                                            */
/* ================================================================== */

export function addPortal(ctx, x, z, yaw, opts = {}) {
  const {
    w0 = 4.4, h0 = 7.2, layers = 4, b = 0.46, stepZ = 0.16, z0 = 0.24,
    trumeauVariant = 'madonna', trumeauScale = 2.05,
    figureVariant = 'saint', angelVariant = 'angel', tympanumRelief = true,
  } = opts;
  const base = M(x, 0, z, 0, yaw, 0);
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(base, local));
  const s0 = archParams(w0, h0).spring;

  // dark backing inside the opening
  add('dark', pointedGlassGeo(w0 + 0.03, h0 + 0.02), M(0, 0, 0.035));

  // nested archivolts receding toward the doors
  let w = w0, h = h0;
  for (let k = 0; k < layers; k++) {
    const zf = z0 + k * stepZ;
    add('trim', archRingGeo(w, h, b, 0.25, 14), M(0, 0, zf - 0.25));
    // colonnette on each jamb of this order
    const sk = archParams(w, h).spring;
    const colTop = sk + 0.10, colBot = 0.62;
    for (const sx of [-1, 1]) {
      const cx = sx * (w / 2 + b / 2);
      add('trim', cylGeo(b * 0.17, b * 0.19, colTop - colBot, 10), M(cx, (colTop + colBot) / 2, zf + 0.045));
      add('trim', Box(b * 0.62, 0.26, b * 0.62, cx, colBot - 0.20, zf + 0.045));
      add('trim', Box(b * 0.66, 0.16, b * 0.66, cx, colTop + 0.03, zf + 0.045));
    }
    w += 2 * b; h += 1.15 * b;
  }
  // outer fillet
  const zOut = z0 + (layers - 1) * stepZ;
  add('trim', archRingGeo(w, h, 0.15, 0.20, 14), M(0, 0, zOut - 0.02));
  const outerW = w + 0.30;

  // step / threshold
  add('trim', Box(outerW + 0.5, 0.24, 1.35, 0, 0.12, 0.38));

  // tympanum plate (fills the inner arch; hidden below lintel by doors/lintel)
  add('trim', pointedGlassGeo(w0 - 0.02, h0 - 0.03), M(0, 0, 0.085));

  // lintel
  const lintelTop = s0 + 0.03, lintelH = 0.34, lintelY = lintelTop - lintelH / 2;
  add('trim', Box(w0 + 0.18, lintelH, 0.36, 0, lintelY, 0.24));
  for (let i = 0; i < 5; i++) {
    const rx = -w0 * 0.32 + i * w0 * 0.16;
    add('trim', torusGeo(0.095, 0.03, 5, 14), M(rx, lintelY, 0.425));
    add('trim', sphereGeo(0.036, rx, lintelY, 0.43, 6, 5));
  }

  // tympanum relief
  const typH = h0 - lintelTop;
  if (tympanumRelief && typH > 1.5) {
    const yc = lintelTop + typH * 0.52;
    const rxM = Math.min(0.66, w0 * 0.155), ryM = Math.min(1.18, typH * 0.31);
    // mandorla plate & ring
    const plate = new THREE.CircleGeometry(0.97, 30);
    add('trim', plate, M(0, yc, 0.10, 0, 0, 0, rxM, ryM, 1));
    add('trim', new THREE.TorusGeometry(1.0, 0.085, 6, 40), M(0, yc, 0.155, 0, 0, 0, rxM, ryM, 1));
    add('trim', new THREE.TorusGeometry(1.12, 0.035, 5, 40), M(0, yc, 0.14, 0, 0, 0, rxM, ryM, 1));
    // central relief figure
    addReliefFigure(ctx, base, 0, yc - 0.60, 0.115, 1.26, figureVariant);
    // flanking angels on the lintel
    const angScale = Math.min(0.95, (self => self)(Math.max(0.68, w0 * 0.205)));
    for (const sx of [-1, 1]) {
      addReliefFigure(ctx, base, sx * (w0 * 0.30), lintelTop + 0.04, 0.13, angScale, angelVariant);
      // small rosettes above
      add('trim', torusGeo(0.135, 0.035, 5, 16), M(sx * w0 * 0.225, lintelTop + typH * 0.72, 0.135));
      add('trim', sphereGeo(0.055, sx * w0 * 0.225, lintelTop + typH * 0.72, 0.14, 6, 5));
    }
    // small wimperg gable over the trumeau statuary
    const wg = new THREE.Shape();
    wg.moveTo(-0.46, 0); wg.lineTo(0.46, 0); wg.lineTo(0, 0.46); wg.closePath();
    add('trim', new THREE.ExtrudeGeometry(wg, { depth: 0.16, bevelEnabled: false }), M(0, lintelTop - 0.01, 0.43));
  }

  // trumeau & doors
  const lintelBottom = lintelTop - lintelH;
  const pedTop = 0.66;
  add('trim', Box(0.62, 0.22, 0.78, 0, 0.11, 0.32));
  add('trim', Box(0.55, pedTop - 0.2, 0.66, 0, 0.2 + (pedTop - 0.2) / 2, 0.27));
  add('trim', Box(0.42, lintelBottom - pedTop, 0.44, 0, pedTop + (lintelBottom - pedTop) / 2, 0.18));
  const statMatrix = mul(base, M(0, pedTop, 0.47, 0, 0, 0, trumeauScale, trumeauScale, trumeauScale));
  const lib = getStatueLib()[trumeauVariant] || getStatueLib().madonna;
  ctx.add('trim', lib.stone, statMatrix);
  if (lib.gold) ctx.add('gold', lib.gold, statMatrix);

  const doorH = lintelBottom - 0.035;
  const leafW = (w0 - 0.44) / 2 - 0.025;
  for (const sx of [-1, 1]) {
    const cx = sx * (0.22 + 0.02 + leafW / 2);
    const shape = pointedShape(leafW, 0, doorH - 0.02);
    const surf = new THREE.ShapeGeometry(shape, 10);
    const pos = surf.attributes.position, uv = surf.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / leafW + 0.5, pos.getY(i) / doorH);
    add('wood', surf, M(cx, 0.03, 0.065));
    // iron straps
    for (const fy of [0.24, 0.49, 0.74]) {
      const y = doorH * fy;
      add('iron', Box(leafW * 0.9, 0.075, 0.035, cx, y, 0.09));
      // hinge barrel
      add('iron', cylGeo(0.055, 0.055, 0.20, 8), M(sx * (Math.abs(cx) + leafW * 0.45), y, 0.095));
      // scroll finial at inner end
      add('iron', torusGeo(0.085, 0.022, 5, 12), M(cx - sx * leafW * 0.34, y, 0.09));
    }
    // hinge-side vertical strap & knocker
    add('iron', Box(0.06, doorH * 0.74, 0.032, sx * (Math.abs(cx) + leafW * 0.38), 0.06 + doorH * 0.37, 0.088));
    add('iron', torusGeo(0.105, 0.026, 6, 16), M(cx - sx * leafW * 0.12, doorH * 0.46, 0.10));
  }

  return { outerW, outerH: h0 + layers * 1.15 * b };
}

/* ================================================================== */
/*  Pinnacles                                                          */
/* ================================================================== */

export function addPinnacle(ctx, x, y, z, size, height, yaw = 0) {
  const base = M(x, y, z, 0, yaw, 0);
  const add = (geo, local) => ctx.add('trim', geo, mul(base, local));
  const bh = size * 0.58;
  add(Box(size, bh, size, 0, bh / 2, 0));
  const hole = { cx: 0, cy: size * 0.30, r: size * 0.145 };
  // four pierced gables
  add(gableGeo(size * 0.98, size * 0.94, 0.16, hole, 16), M(0, bh - 0.05, size / 2 - 0.10));
  add(gableGeo(size * 0.98, size * 0.94, 0.16, hole, 16), M(0, bh - 0.05, -size / 2 + 0.10, 0, Math.PI, 0));
  add(gableGeo(size * 0.98, size * 0.94, 0.16, hole, 16), M(size / 2 - 0.10, bh - 0.05, 0, 0, Math.PI / 2, 0));
  add(gableGeo(size * 0.98, size * 0.94, 0.16, hole, 16), M(-size / 2 + 0.10, bh - 0.05, 0, 0, -Math.PI / 2, 0));
  // small transitional cornice
  add(Box(size * 0.86, 0.16, size * 0.86, 0, bh + size * 0.34, 0));
  // spirelet
  const yBase = bh + size * 0.38;
  const yTop = height - size * 0.16;
  add(pyramidGeo(size * 0.44, Math.max(0.4, yTop - yBase), 8), M(0, yBase, 0));
  // finial
  add(sphereGeo(size * 0.105, 0, height - size * 0.10, 0, 8, 6));
  add(coneGeo(size * 0.055, size * 0.34, 5, 0, height - size * 0.10 + size * 0.2, 0));
  // gable crockets (small buds)
  for (let s = 0; s < 4; s++) {
    for (const side of [-1, 1]) {
      const t = 0.22 + s * 0.2;
      const gx = side * size * 0.98 * (0.5 - t) * 0.92;
      const gy = bh - 0.05 + size * 0.94 * t + 0.05;
      add(sphereGeo(size * 0.055, 0, 0, 0, 6, 4), M(gx, gy, size / 2 + 0.08));
      add(sphereGeo(size * 0.055, 0, 0, 0, 6, 4), M(gx, gy, -size / 2 - 0.08));
    }
  }
}

/* ================================================================== */
/*  Crockets, spires, lucarnes                                         */
/* ================================================================== */

function addCrocket(ctx, bucket, x, y, z, angle, size, tilt = 1.12) {
  const geo = new THREE.ConeGeometry(size * 0.55, size, 5, 1);
  geo.translate(0, size * 0.5, 0);
  ctx.add(bucket, geo, M(x, y, z, tilt, angle, 0));
}

export function addSpire(ctx, opts) {
  const {
    x, y, z, radius, height, sides = 8, rotation = Math.PI / 8,
    crocketStart = 0.07, crocketEnd = 0.95, crocketStep = 1.35, crocketSize = 0.34,
    ribs = true, ribBucket = 'copper', ribRadius = 0.085, crocketBucket = 'roof',
    cap = false,
  } = opts;
  ctx.add('roof', pyramidGeo(radius, height, sides, rotation), M(x, y, z));
  if (cap) {
    const c = new THREE.CircleGeometry(radius * 0.98, sides);
    c.rotateX(Math.PI / 2);
    ctx.add('roof', c, M(x, y + 0.05, z));
  }
  // hip ribs + crockets along vertices
  for (let k = 0; k < sides; k++) {
    const a = rotation + (k / sides) * Math.PI * 2;
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const p0 = new THREE.Vector3(x + dir.x * radius, y, z + dir.z * radius);
    const p1 = new THREE.Vector3(x, y + height, z);
    if (ribs) {
      const len = p0.distanceTo(p1);
      const g = new THREE.CylinderGeometry(ribRadius * 0.55, ribRadius, len, 5, 1);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
      const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
      ctx.add(ribBucket, g, m);
    }
    // crockets
    const ds = crocketStep / height;
    for (let s = crocketStart; s <= crocketEnd; s += ds) {
      const rr = radius * (1 - s) + 0.02;
      addCrocket(ctx, crocketBucket, x + dir.x * rr, y + height * s, z + dir.z * rr, a, crocketSize * (1 - s * 0.35));
    }
  }
}

export function addLucarne(ctx, frame, w = 1.5, bodyH = 2.4, depth = 1.8, roofH = 1.25) {
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(frame, local));
  // body
  add('trim', Box(w, bodyH, depth, 0, bodyH / 2, depth / 2));
  // dark opening + frame on front face
  add('dark', pointedGlassGeo(w * 0.54, bodyH * 0.78), M(0, bodyH * 0.12, depth + 0.015));
  add('trim', archRingGeo(w * 0.54, bodyH * 0.78, 0.11, 0.1, 8), M(0, bodyH * 0.12, depth));
  // little gable
  add('trim', gableGeo(w + 0.34, roofH, 0.14, { cx: 0, cy: roofH * 0.34, r: roofH * 0.16 }, 12), M(0, bodyH - 0.02, depth - 0.02));
  // roof planes
  const half = w / 2 + 0.24;
  const slope = Math.hypot(half, roofH), ang = Math.atan2(roofH, half);
  for (const s of [-1, 1]) {
    add('roof', new THREE.BoxGeometry(slope + 0.12, 0.13, depth + 0.42),
      M(s * half * 0.5, bodyH + roofH * 0.5 + 0.03, depth / 2 + 0.02, 0, 0, -s * ang));
  }
  // finial
  add('gold', sphereGeo(0.09, 0, bodyH + roofH + 0.14, depth - 0.02, 8, 6));
  add('gold', coneGeo(0.055, 0.34, 5, 0, bodyH + roofH + 0.34, depth - 0.02));
}

/* ================================================================== */
/*  Crosses / finials                                                  */
/* ================================================================== */

export function addCross(ctx, x, y, z, scale = 1, bucket = 'gold', opts = {}) {
  const s = scale, add = (geo, local) => ctx.add(bucket, geo, mul(M(x, y, z), local));
  add(sphereGeo(0.26 * s, 0, 0.18 * s, 0, 10, 8));
  add(new THREE.CylinderGeometry(0.07 * s, 0.11 * s, 0.22 * s, 8), M(0, 0.05 * s, 0));
  // vertical shaft
  add(Box(0.12 * s, 2.5 * s, 0.12 * s, 0, 1.5 * s, 0));
  // main crossbar
  add(Box(1.05 * s, 0.12 * s, 0.12 * s, 0, 2.05 * s, 0));
  // second bar (patriarchal)
  add(Box(0.58 * s, 0.11 * s, 0.11 * s, 0, 2.62 * s, 0));
  // finial knobs
  for (const [kx, ky] of [[-0.525, 2.05], [0.525, 2.05], [-0.29, 2.62], [0.29, 2.62], [0, 2.75]]) {
    add(sphereGeo(0.075 * s, kx * s, ky * s, 0, 7, 5));
  }
  // weathercock (on request)
  if (opts.rooster) {
    const shape = new THREE.Shape();
    // stylised rooster silhouette, local x right, y up
    const pts = [
      [-0.05, 0.0], [0.22, 0.02], [0.34, 0.10], [0.47, 0.03], [0.42, 0.20], [0.52, 0.30],
      [0.36, 0.28], [0.30, 0.40], [0.24, 0.30], [0.22, 0.46], [0.13, 0.34], [0.02, 0.33],
      [0.02, 0.25], [0.20, 0.22], [0.15, 0.12], [-0.04, 0.12], [-0.24, 0.02], [-0.36, -0.06],
      [-0.20, -0.03],
    ];
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) shape.moveTo(pts[i][0], pts[i][1]); else shape.lineTo(pts[i][0], pts[i][1]);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false });
    g.translate(-0.035, 0, -0.025);
    add(g, M(0, 2.86 * s, 0, 0, 0, 0, s * 1.25, s * 1.25, s * 1.25));
  }
}

/* ================================================================== */
/*  Gargoyles                                                          */
/* ================================================================== */

export function addGargoyle(ctx, x, y, z, yaw, scale = 1, tilt = -0.12) {
  const base = M(x, y, z, 0, yaw, 0, scale, scale, scale);
  const add = (geo, local) => ctx.add('dark', geo, mul(base, local));
  // torso leaning out
  add(new THREE.CylinderGeometry(0.17, 0.25, 1.15, 6), M(0, -0.16, 0.42, Math.PI / 2 + 0.10, 0, 0));
  // haunches
  add(new THREE.SphereGeometry(0.25, 8, 6), M(0, -0.10, 0.06, 0, 0, 0, 1, 0.85, 1.1));
  // neck & head
  add(new THREE.CylinderGeometry(0.12, 0.17, 0.42, 6), M(0, -0.02, 0.98, Math.PI / 2 - 0.15, 0, 0));
  add(new THREE.SphereGeometry(0.20, 8, 6), M(0, -0.02, 1.22, 0, 0, 0, 1.0, 0.92, 1.08));
  // snout / open jaw
  add(new THREE.BoxGeometry(0.20, 0.13, 0.36), M(0, -0.05, 1.46));
  add(new THREE.BoxGeometry(0.17, 0.06, 0.27), M(0, -0.17, 1.42, -0.28, 0, 0));
  // horns & ears
  for (const s of [-1, 1]) {
    add(new THREE.ConeGeometry(0.05, 0.28, 5), M(s * 0.11, 0.17, 1.17, -0.75, 0, s * -0.35));
    add(new THREE.ConeGeometry(0.045, 0.20, 5), M(s * 0.18, 0.04, 1.22, 0, 0, s * -1.15));
    // wings
    add(new THREE.BoxGeometry(0.62, 0.05, 0.46), M(s * 0.34, 0.22, 0.32, 0.35, s * 0.45, s * 0.52));
    add(new THREE.ConeGeometry(0.12, 0.55, 4), M(s * 0.48, 0.32, 0.16, 0.5, s * 0.4, s * 0.9));
    // forelegs gripping the ledge
    add(new THREE.BoxGeometry(0.09, 0.12, 0.46), M(s * 0.16, -0.22, 0.86, 0.55, 0, 0));
  }
  // tail
  add(new THREE.ConeGeometry(0.07, 0.6, 5), M(0, -0.27, -0.08, -1.15, 0, 0));
}

/* ================================================================== */
/*  Ribbed vault bay                                                   */
/* ================================================================== */

function tubeFromPoints(points, radius, tubular = 18, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, tubular, radius, radial, false);
}

export function addVaultBay(ctx, opts) {
  const {
    x = 0, z = 0, yaw = 0, width: W, length: L, spring, rise,
    k = 0.78, p = 1.42, q = 1.75,
    archStart = true, archEnd = true,
    vaultBucket = 'vault', ribBucket = 'trim', boss = true,
    ribScale = 1, web = true, bossBucket = 'gold', ribs = true,
  } = opts;
  const base = M(x, 0, z, 0, yaw, 0);
  const crown = spring + rise;

  if (web) {
    const nu = 16, nv = 20;
    const pos = [], idx = [];
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1;
        const a = Math.abs(u), b = Math.abs(v);
        const g = 1 - Math.pow(a, p) * (1 - k * Math.pow(1 - b, q));
        pos.push(u * W / 2, spring + rise * g, v * L / 2);
      }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = (j + 1) * (nu + 1) + i;
      const c = (j + 1) * (nu + 1) + i + 1, d = j * (nu + 1) + i + 1;
      idx.push(a, b, d, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    ctx.add(vaultBucket, g, base);
  }

  if (ribs) {
    const ribR = 0.145 * ribScale;
    const N = 16;
    // diagonals
    for (const sign of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const s = (i / N) * 2 - 1;
        const a = Math.abs(s);
        const g = 1 - Math.pow(a, p) * (1 - k * Math.pow(1 - a, q));
        pts.push(new THREE.Vector3(sign * W / 2 * s, spring + rise * g, L / 2 * s));
      }
      ctx.add(ribBucket, tubeFromPoints(pts, ribR, 24, 6), base);
    }
    // transverse arches at bay ends
    for (const [flag, zs] of [[archStart, -L / 2], [archEnd, L / 2]]) {
      if (!flag) continue;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const s = (i / N) * 2 - 1;
        const a = Math.abs(s);
        const g = 1 - Math.pow(a, p);
        pts.push(new THREE.Vector3(W / 2 * s, spring + rise * g, zs));
      }
      ctx.add(ribBucket, tubeFromPoints(pts, ribR * 1.18, 22, 6), base);
    }
    // wall ribs (formerets)
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const s = (i / 12) * 2 - 1;
        const b = Math.abs(s);
        const g = k * Math.pow(1 - b, q);
        pts.push(new THREE.Vector3(sx * W / 2, spring + rise * g, L / 2 * s));
      }
      ctx.add(ribBucket, tubeFromPoints(pts, ribR * 0.62, 14, 5), base);
    }
  }

  if (boss) {
    ctx.add(bossBucket, new THREE.SphereGeometry(0.36 * ribScale, 10, 7), mul(base, M(0, crown - 0.06, 0, 0, 0, 0, 1, 0.5, 1)));
    ctx.add(ribBucket, torusGeo(0.44 * ribScale, 0.085 * ribScale, 5, 16), mul(base, M(0, crown - 0.08, 0)));
    ctx.add(bossBucket, new THREE.ConeGeometry(0.16 * ribScale, 0.42 * ribScale, 8), mul(base, M(0, crown - 0.36 * ribScale, 0, Math.PI, 0, 0)));
  }

  /* ---- Opus VIII: ridge rib, lierne arches and quarter bosses ---- */
  if (opts.lierne !== false) {
    // ridge rib running the length of the bay
    const ribR = 0.145 * ribScale;
    const rr = ribR * 0.78;
    ctx.add(ribBucket, tubeFromPoints([
      new THREE.Vector3(0, crown - 0.04, -L / 2), new THREE.Vector3(0, crown - 0.04, -L / 4),
      new THREE.Vector3(0, crown - 0.04, 0), new THREE.Vector3(0, crown - 0.04, L / 4),
      new THREE.Vector3(0, crown - 0.04, L / 2),
    ], rr, 16, 6), base);
    // two lierne arches spanning the bay at quarter points, following the web surface
    for (const vz of [-0.5, 0.5]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const s = (i / 12) * 2 - 1;
        const a = Math.abs(s);
        const g = 1 - Math.pow(a, p) * (1 - k * Math.pow(1 - Math.abs(vz), q));
        pts.push(new THREE.Vector3(s * W / 2, spring + rise * g - 0.03, vz * L / 2));
      }
      ctx.add(ribBucket, tubeFromPoints(pts, ribR * 0.55, 18, 5), base);
      if (boss) {
        ctx.add(bossBucket, new THREE.SphereGeometry(0.2 * ribScale, 9, 6), mul(base, M(0, crown - 0.09, vz * L / 2, 0, 0, 0, 1, 0.55, 1)));
        ctx.add(ribBucket, torusGeo(0.27 * ribScale, 0.06 * ribScale, 5, 14), mul(base, M(0, crown - 0.1, vz * L / 2)));
      }
    }
  }
}

/* ================================================================== */
/*  Apse half dome (interior)                                          */
/* ================================================================== */

export function addHalfDome(ctx, { cx, cz, yBase, radius, height, ribs = 8, ribBucket = 'trim', vaultBucket = 'vault' }) {
  const nT = 30, nP = 12;
  const pos = [], idx = [];
  for (let i = 0; i <= nP; i++) {
    const phi = (i / nP) * Math.PI / 2;
    const r = radius * Math.cos(phi), y = yBase + height * Math.sin(phi);
    for (let j = 0; j <= nT; j++) {
      const th = (j / nT) * Math.PI;
      pos.push(cx + r * Math.cos(th), y, cz - r * Math.sin(th));
    }
  }
  for (let i = 0; i < nP; i++) for (let j = 0; j < nT; j++) {
    const a = i * (nT + 1) + j, b = (i + 1) * (nT + 1) + j;
    const c = (i + 1) * (nT + 1) + j + 1, d = i * (nT + 1) + j + 1;
    idx.push(a, b, d, b, c, d);
  }
  const web = new THREE.BufferGeometry();
  web.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  web.setIndex(idx);
  web.computeVertexNormals();
  ctx.add(vaultBucket, web);

  // radial ribs
  const nR = ribs;
  for (let k = 0; k <= nR; k++) {
    const th = (k / nR) * Math.PI;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const phi = (i / 12) * Math.PI / 2 * 0.985;
      const r = radius * Math.cos(phi), y = yBase + height * Math.sin(phi) - 0.03;
      pts.push(new THREE.Vector3(cx + r * Math.cos(th), y, cz - r * Math.sin(th)));
    }
    ctx.add(ribBucket, tubeFromPoints(pts, 0.13, 16, 6));
  }
  // base half-ring
  const ringPts = [];
  for (let i = 0; i <= 28; i++) {
    const th = (i / 28) * Math.PI;
    ringPts.push(new THREE.Vector3(cx + radius * Math.cos(th), yBase - 0.05, cz - radius * Math.sin(th)));
  }
  ctx.add(ribBucket, tubeFromPoints(ringPts, 0.19, 36, 6));
  // boss
  ctx.add('gold', new THREE.SphereGeometry(0.4, 10, 6), M(cx, yBase + height - 0.04, cz, 0, 0, 0, 1, 0.5, 1));
  ctx.add(ribBucket, torusGeo(0.5, 0.09, 5, 18), M(cx, yBase + height - 0.07, cz));
}
