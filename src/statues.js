/* ================================================================== */
/*  High-detail procedural Gothic statues                              */
/*  Canonical frame: feet at y=0, top of head ≈ 0.99, faces +Z.        */
/* ================================================================== */
import * as THREE from 'three';
import { M, mul, mergeParts } from './utils.js';

const TAU = Math.PI * 2;
const YUP = new THREE.Vector3(0, 1, 0);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const gauss = (x, c, w) => { const d = (x - c) / w; return Math.exp(-0.5 * d * d); };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function profile(pts) {
  return (y) => {
    if (y <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (y <= pts[i][0]) {
        const t = sstep(0, 1, (y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
        return lerp(pts[i - 1][1], pts[i][1], t);
      }
    }
    return pts[pts.length - 1][1];
  };
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Parametric grid surface: u wraps around (0..1), v runs along (0..1). */
function gridGeo(nu, nv, fn, opts = {}) {
  const { closed = true, capBottom = false, capTop = false } = opts;
  const cols = closed ? nu : nu + 1;
  const pos = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    for (let i = 0; i < cols; i++) {
      const p = fn(i / nu, v);
      pos.push(p[0], p[1], p[2]);
    }
  }
  const idx = [];
  const wrap = (i) => (closed ? (i + 1) % cols : i + 1);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = j * cols + wrap(i), c = (j + 1) * cols + wrap(i), d = (j + 1) * cols + i;
    idx.push(a, b, c, a, c, d);
  }
  if (capBottom) {
    const c = pos.length / 3;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < cols; i++) { sx += pos[i * 3]; sy += pos[i * 3 + 1]; sz += pos[i * 3 + 2]; }
    pos.push(sx / cols, sy / cols - 0.004, sz / cols);
    for (let i = 0; i < nu; i++) idx.push(c, wrap(i), i);
  }
  if (capTop) {
    const base = nv * cols;
    const c = pos.length / 3;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < cols; i++) { sx += pos[(base + i) * 3]; sy += pos[(base + i) * 3 + 1]; sz += pos[(base + i) * 3 + 2]; }
    pos.push(sx / cols, sy / cols + 0.004, sz / cols);
    for (let i = 0; i < nu; i++) idx.push(c, base + i, base + wrap(i));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* Variable-radius tube along a polyline. */
function tubeGeo(points, radii, radial = 8, opts = {}) {
  const { caps = true, lobes = 0, lobeAmp = 0 } = opts;
  const n = points.length;
  const P = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const T = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    T.push(new THREE.Vector3().subVectors(b, a).normalize());
  }
  const N = new THREE.Vector3();
  const ref = Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  N.crossVectors(T[0], ref).normalize();
  const frames = [];
  for (let i = 0; i < n; i++) {
    const t = T[i];
    N.addScaledVector(t, -N.dot(t));
    if (N.lengthSq() < 1e-6) N.set(1, 0, 0);
    N.normalize();
    const B = new THREE.Vector3().crossVectors(t, N).normalize();
    frames.push({ N: N.clone(), B });
  }
  const pos = [];
  for (let i = 0; i < n; i++) {
    const r0 = Array.isArray(radii) ? radii[i] : radii;
    const f = frames[i];
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * TAU;
      const r = r0 * (1 + (lobes ? lobeAmp * Math.cos(lobes * a) : 0));
      const c = Math.cos(a) * r, s = Math.sin(a) * r;
      pos.push(
        P[i].x + f.N.x * c + f.B.x * s,
        P[i].y + f.N.y * c + f.B.y * s,
        P[i].z + f.N.z * c + f.B.z * s,
      );
    }
  }
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) {
    const j1 = (j + 1) % radial;
    const a = i * radial + j, b = i * radial + j1, c = (i + 1) * radial + j1, d = (i + 1) * radial + j;
    idx.push(a, b, c, a, c, d);
  }
  if (caps) {
    let c = pos.length / 3;
    pos.push(P[0].x, P[0].y, P[0].z);
    for (let j = 0; j < radial; j++) { const j1 = (j + 1) % radial; idx.push(c, j1, j); }
    c = pos.length / 3;
    const base = (n - 1) * radial;
    pos.push(P[n - 1].x, P[n - 1].y, P[n - 1].z);
    for (let j = 0; j < radial; j++) { const j1 = (j + 1) % radial; idx.push(c, base + j, base + j1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* Sculpted head: unit sphere displaced with brow, sockets, nose, cheeks, lips, chin. */
function headFaceGeo(R, ws = 30, hs = 24) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = x / 0.84;
    let X = x * 0.84;
    if (y < 0) X *= 1 + 0.21 * y;
    if (y > 0.55) X *= 1 - 0.08 * (y - 0.55);
    let Y = y * 1.12;
    let Z = z * 0.92;
    if (z > 0) {
      const w = Math.pow(z, 0.55);
      let d = 0;
      // nose ridge, tip, wings
      d += 0.130 * gauss(nx, 0, 0.080) * sstep(0.44, 0.16, y) * sstep(-0.30, -0.08, y);
      d += 0.055 * gauss(nx, 0, 0.080) * gauss(y, -0.13, 0.08);
      for (const s of [-1, 1]) d += 0.038 * gauss(nx, s * 0.125, 0.05) * gauss(y, -0.175, 0.05);
      // eye sockets & brow
      for (const s of [-1, 1]) d -= 0.088 * gauss(nx, s * 0.34, 0.135) * gauss(y, 0.085, 0.072);
      d += 0.040 * gauss(y, 0.242, 0.040) * gauss(Math.abs(nx), 0.30, 0.22);
      // cheekbones
      for (const s of [-1, 1]) d += 0.030 * gauss(nx, s * 0.54, 0.16) * gauss(y, -0.075, 0.13);
      // lips
      d += 0.030 * gauss(nx, 0, 0.21) * gauss(y, -0.345, 0.045);
      d += 0.036 * gauss(nx, 0, 0.18) * gauss(y, -0.425, 0.048);
      d -= 0.024 * gauss(nx, 0, 0.24) * gauss(y, -0.385, 0.016);
      // chin
      d += 0.042 * gauss(nx, 0, 0.19) * gauss(y, -0.60, 0.09);
      Z += d * w;
    }
    pos.setXYZ(i, X * R, Y * R, Z * R);
  }
  g.computeVertexNormals();
  return g;
}

export function buildStatueGeo(variant = 'king', low = false) {
  const L = low;
  const stone = [];
  const gold = [];
  const S = (geo, m) => stone.push({ geo, matrix: m });
  const G = (geo, m) => gold.push({ geo, matrix: m });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  /* ================================================================ */
  /*  Plinth                                                          */
  /* ================================================================ */
  S(new THREE.BoxGeometry(0.360, 0.016, 0.285), M(0, 0.008, 0));
  S(new THREE.BoxGeometry(0.325, 0.014, 0.255), M(0, 0.023, 0));
  S(new THREE.BoxGeometry(0.292, 0.010, 0.228), M(0, 0.035, 0));

  /* ================================================================ */
  /*  Body & robe                                                     */
  /* ================================================================ */
  const Y_BOT = 0.038, Y_TOP = 0.845;
  const R_BODY = profile([
    [0.038, 0.148], [0.10, 0.156], [0.22, 0.151], [0.36, 0.139],
    [0.48, 0.128], [0.565, 0.120], [0.60, 0.118], [0.66, 0.129],
    [0.72, 0.141], [0.775, 0.146], [0.805, 0.128], [0.825, 0.084], [0.845, 0.058],
  ]);
  const SWAY = profile([[0.038, 0.005], [0.30, 0.008], [0.56, 0.013], [0.66, 0.011], [0.76, 0.005], [0.845, 0.0]]);
  const ZS = 0.80;
  const twist = variant === 'madonna' ? 0 : 0.05;

  function robeR(y, th) {
    const base = R_BODY(y);
    const v = clamp((y - Y_BOT) / (Y_TOP - Y_BOT), 0, 1);
    const waist = gauss(y, 0.60, 0.085);
    const amp = 0.075 * (1 - 0.72 * v) * (1 - 0.35 * waist) + 0.006;
    let f = 0.50 * Math.cos(7 * th + 0.9 * Math.sin(3.1 * y) + 0.8 + twist * 8)
      + 0.30 * Math.cos(11 * th - 2.3 * y + 2.1)
      + 0.20 * Math.cos(4 * th + 0.7 * y + 1.4);
    f += 0.22 * Math.cos(2 * th + 6.5 * (y - 0.18) + 0.5) * sstep(0.74, 0.22, y);
    let r = base * (1 + amp * f);
    // knee pressing through the cloth (front-right)
    r += 0.030 * gauss(th, 0.46, 0.36) * gauss(y, 0.24, 0.12);
    // hem flare and ripple
    const hem = sstep(0.16, Y_BOT, y);
    r += hem * (0.014 + 0.011 * Math.cos(9 * th + 0.9));
    r *= 1 - 0.04 * waist;
    return r;
  }

  S(gridGeo(L ? 20 : 46, L ? 20 : 46, (u, v) => {
    const y = lerp(Y_BOT, Y_TOP, v);
    const th = u * TAU;
    const r = robeR(y, th);
    return [Math.sin(th) * r + SWAY(y), y, Math.cos(th) * r * ZS];
  }, { closed: true, capBottom: true }));

  /* ---------------- mantle (open at the front) ---------------- */
  const M_BOT = 0.064;
  function mantlePt(u, v) {
    const open = lerp(0.88, 0.60, v);
    const th = open + u * (TAU - 2 * open);
    let y, rBase;
    if (v < 0.085) {
      const t = sstep(0, 1, v / 0.085);
      y = lerp(0.838, 0.802, t);
      rBase = lerp(0.072, 0.178, Math.sqrt(t));
    } else {
      const t = (v - 0.085) / (1 - 0.085);
      y = lerp(0.802, M_BOT, t);
      const bodyR = R_BODY(clamp(y, 0.05, 0.80)) + 0.018 + 0.030 * Math.pow(t, 1.2);
      rBase = lerp(0.178, bodyR, sstep(0, 0.16, t));
    }
    const fold = (0.007 + 0.024 * v) * (0.55 * Math.cos(5 * th + 0.6 + 1.3 * v) + 0.45 * Math.cos(9 * th - 1.2 + 0.7 * v));
    const r = rBase + fold;
    return [Math.sin(th) * r + SWAY(y) * 1.04, y, Math.cos(th) * r * (ZS + 0.015)];
  }
  S(gridGeo(L ? 16 : 36, L ? 14 : 32, (u, v) => mantlePt(u, v), { closed: false }));

  const linePts = (fn, n) => {
    const a = [];
    for (let i = 0; i <= n; i++) { const p = fn(i / n); a.push(new THREE.Vector3(p[0], p[1], p[2])); }
    return a;
  };
  if (!L) {
    S(tubeGeo(linePts((t) => mantlePt(0, t), 16), 0.0055, 6));
    S(tubeGeo(linePts((t) => mantlePt(1, t), 16), 0.0055, 6));
    S(tubeGeo(linePts((t) => mantlePt(t, 1), 26), 0.0065, 6));
    S(tubeGeo(linePts((t) => mantlePt(t, 0), 26), 0.0085, 7));
  }

  // pectoral clasp (morse)
  {
    const cz = R_BODY(0.790) * ZS + 0.026;
    G(new THREE.CylinderGeometry(0.021, 0.021, 0.010, L ? 10 : 18), M(0, 0.790, cz, Math.PI / 2, 0, 0));
    G(new THREE.TorusGeometry(0.021, 0.0055, L ? 4 : 6, L ? 10 : 18), M(0, 0.790, cz + 0.004));
    if (!L) {
      G(new THREE.SphereGeometry(0.009, 8, 6), M(0, 0.790, cz + 0.008, 0, 0, 0, 1, 1, 0.7));
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        G(new THREE.SphereGeometry(0.0042, 5, 4), M(Math.cos(a) * 0.022, 0.790 + Math.sin(a) * 0.022, cz + 0.006));
      }
    }
  }

  /* ---------------- belt ---------------- */
  function addBelt() {
    const y0 = 0.585;
    S(gridGeo(L ? 16 : 40, L ? 2 : 4, (u, v) => {
      const th = u * TAU;
      const y = y0 + (v - 0.5) * 0.034 + 0.003 * Math.cos(2 * th);
      const r = robeR(y, th) + 0.008;
      return [Math.sin(th) * r + SWAY(y), y, Math.cos(th) * r * ZS];
    }, { closed: true }));
    const kz = robeR(y0, 0.12) * ZS + 0.016;
    const kx = 0.020;
    S(new THREE.SphereGeometry(0.017, L ? 6 : 10, L ? 5 : 8), M(kx, y0 - 0.003, kz, 0, 0, 0, 1, 0.85, 0.7));
    for (const [dx, len, ph] of [[-0.014, 0.17, 0.2], [0.028, 0.13, -0.3]]) {
      const pts = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6;
        pts.push(V(
          kx + dx + Math.sin(t * 2.6 + ph) * 0.012 + t * dx * 2.2,
          y0 - 0.010 - t * len,
          kz + Math.cos(t * 2.2 + ph) * 0.010 + 0.022 * Math.sin(t * Math.PI * 0.9) - t * 0.040,
        ));
      }
      S(tubeGeo(pts, 0.009, L ? 4 : 6));
      const e = pts[pts.length - 1];
      S(new THREE.ConeGeometry(0.011, 0.028, L ? 5 : 7), M(e.x, e.y - 0.018, e.z));
    }
  }

  /* ================================================================ */
  /*  Head group                                                      */
  /* ================================================================ */
  const HR = 0.060;
  const isFem = variant === 'madonna';
  const HEAD_Y = 0.922 - (isFem ? 0.004 : 0);
  const headTurn = variant === 'saint' ? -0.12 : variant === 'bishop' ? 0.09 : isFem ? 0.05 : 0.0;
  const headTilt = variant === 'saint' ? -0.055 : isFem ? 0.12 : variant === 'king' ? 0.025 : 0.015;
  const headM = M(0, HEAD_Y, 0.004, headTilt, headTurn, 0);

  // face
  S(headFaceGeo(HR, L ? 16 : 30, L ? 12 : 24), headM);

  // ears
  for (const s of [-1, 1]) {
    if (!L) S(new THREE.SphereGeometry(1, 8, 6), mul(headM, M(s * 0.053, -0.004, -0.004, 0, 0, 0, 0.010, 0.020, 0.014)));
  }

  // eyes: eyeball seated in the socket, upper lid and brow ridge
  if (!L) for (const s of [-1, 1]) {
    S(new THREE.SphereGeometry(0.0062, 8, 6), mul(headM, M(s * 0.0146, 0.0050, 0.0508, 0, 0, 0, 1, 0.78, 0.58)));
    S(new THREE.SphereGeometry(1, 8, 6), mul(headM, M(s * 0.0152, 0.0192, 0.0522, 0.12, 0, s * 0.08, 0.0120, 0.0028, 0.0042)));
  }
  // neck
  S(new THREE.CylinderGeometry(0.036, 0.046, 0.10, 12), M(0, 0.818, 0.002, 0.04, 0, 0));

  // hair cap (open over the face)
  if (!isFem) {
    S(new THREE.SphereGeometry(1, L ? 14 : 26, L ? 8 : 14, Math.PI / 2 + 0.72, TAU - 1.44, 0, 1.58),
      mul(headM, M(0, 0.005, -0.004, 0, 0, 0, 0.065, 0.074, 0.066)));

    // carved curls
    const R = rng(variant.length * 7919 + 31);
    for (let ri = 0; ri < 4; ri++) {
      const theta = 0.26 + ri * 0.31;
      const n = 13;
      for (let k = 0; k < n; k++) {
        const phi = (k / n) * TAU + ri * 0.27;
        if (L && (k + ri) % 3 !== 0) continue;
        const rel = Math.atan2(Math.sin(phi - Math.PI / 2), Math.cos(phi - Math.PI / 2));
        if (Math.abs(rel) < 0.82 + 0.03 * ri) continue;
        const st = Math.sin(theta), ct = Math.cos(theta);
        const px = -Math.cos(phi) * st * 0.066;
        const py = ct * 0.075 + 0.006;
        const pz = Math.sin(phi) * st * 0.067 - 0.004;
        const rad = 0.0088 + R() * 0.0032;
        const g = new THREE.TorusGeometry(rad, rad * 0.46, 5, 8, 4.4);
        const dir = V(px, py - 0.006, pz + 0.004).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir);
        const qs = new THREE.Quaternion().setFromAxisAngle(dir, R() * TAU);
        const mm = new THREE.Matrix4().compose(V(px, py, pz), qs.multiply(q), V(1, 1, 1));
        S(g, mul(headM, mm));
      }
    }
  }

  // beard (male variants)
  if (variant !== 'angel' && !isFem) {
    const len = variant === 'king' ? 1.0 : variant === 'bishop' ? 0.72 : 0.55;
    const hq = (x, y, z, sx, sy, sz, rx = 0) => mul(headM, M(x, y, z, rx, 0, 0, sx, sy, sz));
    const h = 0.082 * len;
    S(new THREE.SphereGeometry(1, L ? 8 : 16, L ? 6 : 12), hq(0, -0.060, 0.022, 0.034, 0.026, 0.024));
    for (const s of [-1, 1]) S(new THREE.SphereGeometry(1, L ? 6 : 10, L ? 5 : 8), hq(s * 0.030, -0.042, 0.018, 0.014, 0.025, 0.020));
    S(new THREE.ConeGeometry(0.022, h, L ? 6 : 9), hq(0, -0.066 - h / 2, 0.030, 1, 1, 0.70, Math.PI));
    // moustache locks
    if (!L) for (const s of [-1, 1]) {
      S(tubeGeo([
        V(0, -0.026, 0.056), V(s * 0.013, -0.030, 0.055),
        V(s * 0.026, -0.037, 0.047), V(s * 0.034, -0.046, 0.037),
      ], [0.0044, 0.0040, 0.0031, 0.0018], 6), headM);
    }
    // curls in the beard
    if (!L) for (const s of [-1, 1]) {
      S(new THREE.TorusGeometry(0.009, 0.0040, 5, 8, 4.2), hq(s * 0.012, -0.058, 0.050, 1, 1, 1, 0.2));
    }
  }

  /* ---------------- halo ---------------- */
  function addHalo(r, cy = 0.010, cz = -0.070) {
    G(new THREE.CylinderGeometry(r, r, 0.007, L ? 16 : 32), mul(headM, M(0, cy, cz, Math.PI / 2, 0, 0)));
    G(new THREE.TorusGeometry(r, 0.0085, L ? 4 : 6, L ? 16 : 32), mul(headM, M(0, cy, cz)));
    if (!L) G(new THREE.TorusGeometry(r * 0.80, 0.0045, 4, 26), mul(headM, M(0, cy, cz + 0.005)));
    if (!L) for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      if (Math.sin(a) < -0.55) continue;
      G(new THREE.BoxGeometry(0.004, r * 0.13, 0.005),
        mul(headM, M(Math.cos(a) * r * 0.90, cy + Math.sin(a) * r * 0.90, cz + 0.004, 0, 0, a + Math.PI / 2)));
    }
  }

  /* ---------------- crown ---------------- */
  function addCrown(r, { arches = false, points = 8, bandH = 0.048, yb = 0.036 } = {}) {
    const m0 = mul(headM, M(0, yb, -0.004));
    const add = (geo, local) => G(geo, mul(m0, local));
    add(new THREE.CylinderGeometry(r * 1.04, r * 0.97, bandH, L ? 12 : 22), M(0, 0, 0));
    add(new THREE.TorusGeometry(r * 1.04, 0.0075, L ? 4 : 5, L ? 12 : 24), M(0, bandH / 2, 0, Math.PI / 2, 0, 0));
    add(new THREE.TorusGeometry(r * 0.975, 0.0065, L ? 4 : 5, L ? 12 : 24), M(0, -bandH / 2 + 0.002, 0, Math.PI / 2, 0, 0));
    for (let k = 0; k < points; k++) {
      const a = (k / points) * TAU;
      const px = Math.sin(a) * r, pz = Math.cos(a) * r;
      const tx = Math.cos(a), tz = -Math.sin(a);
      // fleur-de-lis point: tall centre petal + two curling side petals
      add(new THREE.SphereGeometry(1, L ? 5 : 8, L ? 4 : 6), M(px, bandH / 2 + 0.030, pz, 0, a, 0, 0.010, 0.033, 0.005));
      if (!L) for (const s of [-1, 1]) {
        add(new THREE.SphereGeometry(1, 8, 6),
          M(px + tx * s * 0.013, bandH / 2 + 0.018, pz + tz * s * 0.013, 0, a, s * 0.62, 0.007, 0.017, 0.0045));
        add(new THREE.TorusGeometry(0.0085, 0.0035, 4, 8, 4.2),
          M(px + tx * s * 0.016, bandH / 2 + 0.005, pz + tz * s * 0.016, 0, a, s * 0.9));
      }
      // bead between points
      if (!L) {
        const a2 = a + Math.PI / points;
        add(new THREE.SphereGeometry(0.0065, 6, 5), M(Math.sin(a2) * r * 1.03, bandH / 2 + 0.004, Math.cos(a2) * r * 1.03));
      }
    }
    if (arches) {
      for (const s of [0, Math.PI / 2]) {
        add(new THREE.TorusGeometry(r * 0.96, 0.008, L ? 4 : 5, L ? 10 : 18, Math.PI), M(0, bandH / 2 + 0.004, 0, 0, s, 0, 1, 0.86, 1));
      }
      const topY = bandH / 2 + 0.004 + r * 0.96 * 0.86;
      add(new THREE.SphereGeometry(0.015, 9, 7), M(0, topY + 0.010, 0));
      add(new THREE.BoxGeometry(0.0045, 0.034, 0.0045), M(0, topY + 0.036, 0));
      add(new THREE.BoxGeometry(0.020, 0.0045, 0.0045), M(0, topY + 0.036, 0));
    }
  }

  /* ---------------- mitre ---------------- */
  function addMitre() {
    const m0 = mul(headM, M(0, 0.032, -0.004, -0.07, 0, 0));
    const add = (geo, local) => S(geo, mul(m0, local));
    const goldAdd = (geo, local) => G(geo, mul(m0, local));
    const w = 0.108, h = 0.190;
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0);
    s.quadraticCurveTo(w * 0.45, h * 0.60, 0, h);
    s.quadraticCurveTo(-w * 0.45, h * 0.60, -w / 2, 0);
    const plate = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: L ? 3 : 8 });
    const front = plate;
    const back = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: L ? 3 : 8 });
    add(front, M(0, 0.004, 0.024));
    add(back, M(0, 0.004, -0.036));
    // filler between the two horns
    add(new THREE.SphereGeometry(1, L ? 8 : 14, L ? 6 : 12), M(0, 0.105, -0.006, 0, 0, 0, 0.040, 0.082, 0.026));
    // gold band at the base
    goldAdd(new THREE.TorusGeometry(0.059, 0.012, L ? 4 : 6, L ? 12 : 24), M(0, 0.020, -0.006, Math.PI / 2, 0, 0, 1.0, 0.62, 1));
    // central gold strip on the front
    goldAdd(new THREE.BoxGeometry(0.013, h * 0.82, 0.006), M(0, 0.012 + h * 0.41, 0.038));
    goldAdd(new THREE.BoxGeometry(0.024, 0.005, 0.006), M(0, 0.012 + h * 0.66, 0.038));
    // top cross
    goldAdd(new THREE.BoxGeometry(0.005, 0.036, 0.005), M(0, 0.004 + h + 0.012, 0.002));
    goldAdd(new THREE.BoxGeometry(0.022, 0.005, 0.005), M(0, 0.004 + h + 0.016, 0.002));
    // lappets (infulae) hanging behind
    if (!L) for (const sd of [-1, 1]) {
      const pts = [
        V(sd * 0.028, 0.020, -0.040), V(sd * 0.040, -0.020, -0.052),
        V(sd * 0.048, -0.068, -0.058), V(sd * 0.050, -0.112, -0.056),
      ];
      S(tubeGeo(pts, [0.012, 0.011, 0.011, 0.012], 6, { caps: true }), m0);
      S(new THREE.ConeGeometry(0.011, 0.026, 6), mul(m0, M(sd * 0.050, -0.122, -0.056)));
    }
  }

  /* ---------------- veil (madonna) ---------------- */
  function addVeil() {
    S(new THREE.SphereGeometry(1, L ? 14 : 26, L ? 8 : 16, Math.PI / 2 + 0.66, TAU - 1.32, 0, 1.84),
      mul(headM, M(0, 0.004, -0.006, 0, 0, 0, 0.080, 0.089, 0.082)));
    if (!L) for (const sd of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const th = 0.16 + (i / 10) * 1.55;
        pts.push(V(sd * 0.613 * Math.sin(th) * 0.080, 0.089 * Math.cos(th) + 0.004, 0.79 * Math.sin(th) * 0.082 - 0.006));
      }
      S(tubeGeo(pts, 0.0052, 6), headM);
    }
    S(gridGeo(L ? 16 : 32, L ? 8 : 14, (u, v) => {
      const th = u * TAU;
      const y = lerp(-0.018, -0.128, v);
      const r = lerp(0.084, 0.160, Math.pow(v, 0.85)) * (1 + 0.055 * Math.cos(6 * th + 0.5) * v) * (1 + 0.05 * v * Math.cos(2 * th + 0.7));
      return [Math.sin(th) * r, y, Math.cos(th) * r * 0.90 - 0.006];
    }, { closed: true }), headM);
  }

  /* ================================================================ */
  /*  Arms, sleeves & hands                                           */
  /* ================================================================ */
  const CAP = (r, len) => new THREE.CapsuleGeometry(r, len, 3, 6);

  function addSleeve(sh, el, wr) {
    const curve = new THREE.CatmullRomCurve3([sh, el, wr]);
    if (L) {
      const p2 = curve.getPoints(4);
      const d2 = new THREE.Vector3().subVectors(wr, el).normalize();
      p2.push(wr.clone().addScaledVector(d2, 0.014));
      S(tubeGeo(p2, [0.050, 0.049, 0.046, 0.043, 0.042, 0.050], 6, { caps: true }));
      const q2 = new THREE.Quaternion().setFromUnitVectors(YUP, d2);
      const m2 = new THREE.Matrix4().compose(wr.clone().addScaledVector(d2, 0.006), q2, V(1, 1, 1));
      S(new THREE.TorusGeometry(0.049, 0.0065, 4, 10), mul(m2, M(0, 0, 0, Math.PI / 2, 0, 0)));
      S(new THREE.SphereGeometry(1, 6, 5), M(sh.x + Math.sign(sh.x) * 0.012, sh.y - 0.006, sh.z, 0, 0, 0, 0.048, 0.042, 0.044));
      return;
    }
    const pts = curve.getPoints(9);
    const dir = new THREE.Vector3().subVectors(wr, el).normalize();
    pts.push(wr.clone().addScaledVector(dir, 0.014));
    const rad = [0.050, 0.052, 0.051, 0.049, 0.047, 0.045, 0.043, 0.041, 0.040, 0.043, 0.052];
    S(tubeGeo(pts, rad, 12, { caps: true, lobes: 5, lobeAmp: 0.055 }));
    // cuff roll
    const q = new THREE.Quaternion().setFromUnitVectors(YUP, dir);
    const m = new THREE.Matrix4().compose(wr.clone().addScaledVector(dir, 0.006), q, V(1, 1, 1));
    S(new THREE.TorusGeometry(0.049, 0.0065, 6, 18), mul(m, M(0, 0, 0, Math.PI / 2, 0, 0)));
    // soft shoulder fill (small, hidden under the mantle)
    S(new THREE.SphereGeometry(1, 12, 9), M(sh.x + Math.sign(sh.x) * 0.012, sh.y - 0.006, sh.z, 0, 0, 0, 0.048, 0.042, 0.044));
  }

  function addHand(pos, dirV, kind = 'fist', side = 1) {
    const q = new THREE.Quaternion().setFromUnitVectors(YUP, dirV.clone().normalize());
    const base = new THREE.Matrix4().compose(pos, q, V(1, 1, 1));
    const part = (geo, local) => S(geo, mul(base, local));
    if (L) {
      if (kind === 'fist') part(new THREE.SphereGeometry(1, 6, 5), M(0, 0.014, -0.002, 0, 0, 0, 0.020, 0.026, 0.014));
      else part(new THREE.SphereGeometry(1, 6, 5), M(0, 0.034, 0.002, 0.18, 0, 0, 0.021, 0.042, 0.011));
      return;
    }
    part(new THREE.SphereGeometry(1, 10, 8), M(0, 0.020, -0.008, 0, 0, 0, 0.019, 0.025, 0.011));
    if (kind === 'fist') {
      for (let k = 0; k < 4; k++) {
        const fy = -0.017 + k * 0.0100;
        part(new THREE.TorusGeometry(0.0110, 0.0048, 5, 8, 4.8), M(side * 0.001, fy, 0.000, Math.PI / 2, 0, side * 0.35));
      }
      part(CAP(0.0048, 0.016), M(side * 0.015, 0.018, 0.006, 0.5, 0, side * 0.6));
    } else {
      // four fingers sculpted as one slightly cupped slab with two grooves
      part(new THREE.SphereGeometry(1, 12, 9), M(0, 0.052, 0.004, 0.18, 0, 0, 0.0215, 0.030, 0.0085));
      part(new THREE.SphereGeometry(1, 8, 6), M(-side * 0.020, 0.030, 0.008, 0.35, 0, -side * 0.78, 0.0056, 0.011, 0.0056));
    }
  }

  /* ================================================================ */
  /*  Wings (angel)                                                   */
  /* ================================================================ */
  function addWing(side) {
    const root = V(side * 0.062, 0.762, -0.070);
    const ctrl = V(side * 0.235, 0.735, -0.082);
    const tip = V(side * 0.425, 0.960, -0.105);
    const bez = (t) => V(
      root.x * (1 - t) * (1 - t) + ctrl.x * 2 * (1 - t) * t + tip.x * t * t,
      root.y * (1 - t) * (1 - t) + ctrl.y * 2 * (1 - t) * t + tip.y * t * t,
      root.z * (1 - t) * (1 - t) + ctrl.z * 2 * (1 - t) * t + tip.z * t * t,
    );
    const dbez = (t) => V(
      (ctrl.x - root.x) * 2 * (1 - t) + (tip.x - ctrl.x) * 2 * t,
      (ctrl.y - root.y) * 2 * (1 - t) + (tip.y - ctrl.y) * 2 * t,
      (ctrl.z - root.z) * 2 * (1 - t) + (tip.z - ctrl.z) * 2 * t,
    ).normalize();
    const mkShape = (w1, w2) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.quadraticCurveTo(w1, 0.20, w1 * 0.90, 0.62);
      s.quadraticCurveTo(w1 * 0.60, 0.93, 0, 1.0);
      s.quadraticCurveTo(-w2 * 0.62, 0.93, -w2 * 0.86, 0.60);
      s.quadraticCurveTo(-w2 * 0.95, 0.18, 0, 0);
      return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: L ? 2 : 5 });
    };
    const primary = mkShape(0.16, 0.13);
    const covert = mkShape(0.21, 0.17);
    const n0 = V(side * 0.10, 0.12, 1).normalize();
    const WR = rng(901);
    const lay = (u, L, W, geo, zoff) => {
      L *= 0.93 + WR() * 0.13;
      const p = bez(u);
      const dir = V(side * (0.26 + 0.34 * u), -1, -0.06 - 0.10 * u).normalize();
      const ex = new THREE.Vector3().crossVectors(dir, n0).normalize();
      const ez = new THREE.Vector3().crossVectors(ex, dir).normalize();
      const m = new THREE.Matrix4().makeBasis(ex.multiplyScalar(W), dir.clone().multiplyScalar(L), ez);
      m.setPosition(p.x, p.y, p.z + zoff);
      S(geo, m);
      if (!low) {
        const sp = [
          p.clone().addScaledVector(dir, 0.008).addScaledVector(ez, 0.009),
          p.clone().addScaledVector(dir, L * 0.55).addScaledVector(ez, 0.010),
          p.clone().addScaledVector(dir, L * 0.92).addScaledVector(ez, 0.008),
        ];
        S(tubeGeo(sp, [0.0062, 0.0042, 0.0016], 5, { caps: true }));
      }
    };
    const nP = low ? 7 : 11, nC = low ? 4 : 8;
    for (let k = 0; k < nP; k++) {
      const t = k / (nP - 1);
      lay(0.08 + t * 0.88, lerp(0.24, 0.40, Math.pow(t, 0.72)), low ? 0.34 : 0.29, primary, 0.003 * (k % 2));
    }
    for (let k = 0; k < nC; k++) {
      const t = k / (nC - 1);
      lay(0.07 + t * 0.66, lerp(0.13, 0.195, t), 0.36, covert, 0.020 + 0.002 * (k % 2));
    }
  }

  /* ================================================================ */
  /*  Regalia helpers                                                 */
  /* ================================================================ */
  function addSceptre(x, z) {
    const topY = 0.900, botY = 0.040;
    S(tubeGeo([V(x, botY, z), V(x, (botY + topY) / 2, z), V(x, topY, z)], [0.0105, 0.0095, 0.0090], L ? 5 : 8, { caps: true }));
    for (const yy of [0.10, 0.34, 0.58, 0.78]) {
      if (L && yy !== 0.58) continue;
      G(new THREE.SphereGeometry(0.016, L ? 5 : 8, L ? 4 : 6), M(x, yy, z, 0, 0, 0, 1, 0.78, 1));
    }
    if (!L) G(new THREE.TorusGeometry(0.016, 0.006, 5, 12), M(x, topY + 0.004, z, Math.PI / 2, 0, 0));
    G(new THREE.SphereGeometry(0.026, L ? 6 : 10, L ? 5 : 8), M(x, topY + 0.036, z));
    // fleur-de-lis finial
    G(new THREE.SphereGeometry(1, L ? 6 : 9, L ? 5 : 7), M(x, topY + 0.074, z, 0, 0, 0, 0.014, 0.036, 0.010));
    if (!L) for (const s of [-1, 1]) {
      G(new THREE.SphereGeometry(1, 8, 6), M(x + s * 0.025, topY + 0.060, z, 0, 0, s * -0.55, 0.011, 0.024, 0.008));
      G(new THREE.TorusGeometry(0.010, 0.0042, 5, 9, 4.2), M(x + s * 0.026, topY + 0.036, z, 0, 0, s * 0.6));
    }
  }

  function addSword() {
    const base = M(-0.166, 0.042, 0.062, 0.02, 0.10, 0.045);
    const part = (geo, local) => S(geo, mul(base, local));
    const gpart = (geo, local) => G(geo, mul(base, local));
    part(new THREE.BoxGeometry(0.036, 0.395, 0.016), M(0, 0.20, 0));
    gpart(new THREE.BoxGeometry(0.041, 0.030, 0.021), M(0, 0.386, 0));
    gpart(new THREE.ConeGeometry(0.020, 0.044, 6), M(0, 0.0, 0, Math.PI, 0, 0, 0.9, 1, 0.5));
    gpart(new THREE.BoxGeometry(0.115, 0.018, 0.022), M(0, 0.408, 0));
    for (const s of [-1, 1]) gpart(new THREE.SphereGeometry(0.010, 6, 5), M(s * 0.057, 0.408, 0));
    part(new THREE.CylinderGeometry(0.012, 0.014, 0.082, L ? 5 : 8), M(0, 0.458, 0));
    gpart(new THREE.SphereGeometry(0.019, L ? 5 : 8, L ? 4 : 6), M(0, 0.508, 0, 0, 0, 0, 1, 0.9, 1));
  }

  function addCrozier(x, z) {
    S(tubeGeo([V(x, 0.040, z), V(x, 0.46, z), V(x, 0.900, z)], [0.0115, 0.0110, 0.0105], L ? 5 : 8, { caps: true }));
    for (const yy of [0.20, 0.42, 0.64, 0.84]) {
      if (!L) G(new THREE.TorusGeometry(0.0135, 0.0046, 5, 12), M(x, yy, z, Math.PI / 2, 0, 0));
    }
    const hp = [];
    const cy0 = 0.962, R0 = 0.062, n = L ? 10 : 20;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const ang = -Math.PI / 2 - t * Math.PI * 1.62;
      const rad = R0 * (1 - 0.52 * t);
      hp.push(V(x + Math.cos(ang) * rad, cy0 + Math.sin(ang) * rad, z));
    }
    G(tubeGeo(hp, hp.map((_, i) => 0.0145 * (1 - 0.48 * (i / n))), L ? 5 : 8, { caps: true }));
    if (!L) {
      // leaf bud on the outside of the crook
      G(new THREE.SphereGeometry(1, 8, 6), M(x - 0.072, 0.982, z, 0, 0, 0.45, 0.010, 0.026, 0.008));
      G(new THREE.TorusGeometry(0.010, 0.0042, 5, 9, 4.2), M(x - 0.074, 0.956, z, 0, 0, 1.9));
    }
  }

  function addBook(cx, cy, cz, yaw, pitch, roll, w = 0.135, h = 0.175, t = 0.046) {
    const bm = M(cx, cy, cz, pitch, yaw, roll);
    const part = (geo, local, g) => (g ? G(geo, mul(bm, local)) : S(geo, mul(bm, local)));
    part(new THREE.BoxGeometry(w, h, 0.010), M(0, 0, -t / 2 + 0.005));
    part(new THREE.BoxGeometry(w, h, 0.010), M(0, 0, t / 2 - 0.005));
    part(new THREE.BoxGeometry(w - 0.014, h - 0.018, t - 0.022), M(0.003, 0, 0));
    part(new THREE.CylinderGeometry(t / 2 - 0.002, t / 2 - 0.002, h, L ? 5 : 10), M(-w / 2 + 0.002, 0, 0));
    if (L) {
      part(new THREE.BoxGeometry(w * 0.5, h * 0.14, 0.008), M(0, h * 0.30, t / 2 + 0.002), true);
      part(new THREE.BoxGeometry(w * 0.14, h * 0.5, 0.008), M(0, h * 0.30, t / 2 + 0.002), true);
      return;
    }
    for (const sy of [-1, 1]) part(new THREE.BoxGeometry(w * 0.82, 0.008, 0.006), M(0, sy * h * 0.40, t / 2 + 0.001), true);
    for (const sx of [-1, 1]) part(new THREE.BoxGeometry(0.008, h * 0.80, 0.006), M(sx * w * 0.41, 0, t / 2 + 0.001), true);
    part(new THREE.TorusGeometry(0.019, 0.005, 5, 14), M(0, 0, t / 2 + 0.002), true);
    part(new THREE.SphereGeometry(0.010, 7, 5), M(0, 0, t / 2 + 0.003, 0, 0, 0, 1, 1, 0.5), true);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      part(new THREE.SphereGeometry(0.008, 6, 5), M(sx * w * 0.44, sy * h * 0.44, t / 2), true);
    }
    for (const sy of [-0.3, 0.3]) part(new THREE.BoxGeometry(0.016, 0.032, t + 0.006), M(w / 2 + 0.002, sy * h, 0), true);
  }

  function addChild() {
    const cm = M(-0.092, 0.602, 0.142, 0.08, 0.12, 0.18, 0.85, 0.85, 0.85);
    const part = (geo, local, g) => (g ? G(geo, mul(cm, local)) : S(geo, mul(cm, local)));
    // swaddled body
    part(new THREE.SphereGeometry(1, L ? 8 : 14, L ? 6 : 12), M(0, -0.012, 0, 0, 0, 0.10, 0.050, 0.112, 0.043));
    for (let i = 0; i < (L ? 2 : 4); i++) {
      part(new THREE.TorusGeometry(0.047, 0.0085, L ? 4 : 5, L ? 10 : 16),
        M(0, -0.082 + i * (L ? 0.10 : 0.040), 0, Math.PI / 2, 0, 0.12 + i * 0.12, 0.96, 0.82, 1));
    }
    // head + curl cap
    part(new THREE.SphereGeometry(0.040, L ? 8 : 14, L ? 6 : 12), M(0, 0.118, 0.005, 0, 0, 0, 0.92, 1.0, 0.95));
    if (!L) part(new THREE.SphereGeometry(1, 14, 10, Math.PI / 2 + 0.85, TAU - 1.7, 0, 1.5),
      M(0, 0.122, 0.003, 0, 0, 0, 0.042, 0.044, 0.043));
    // arms
    if (!L) {
      part(tubeGeo([V(-0.038, 0.020, 0.010), V(-0.054, 0.048, 0.034), V(-0.030, 0.082, 0.050)], [0.021, 0.018, 0.015], 7));
      part(tubeGeo([V(0.038, 0.020, 0.010), V(0.054, 0.046, 0.036), V(0.036, 0.078, 0.052)], [0.021, 0.018, 0.015], 7));
    }
    // halo
    part(new THREE.CylinderGeometry(0.046, 0.046, 0.005, L ? 10 : 20), M(0, 0.128, -0.047, Math.PI / 2, 0, 0), true);
    if (!L) part(new THREE.TorusGeometry(0.046, 0.0055, 5, 20), M(0, 0.128, -0.047), true);
  }

  function addStola() {
    if (L) return;
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const y = lerp(0.795, 0.165, t);
        const th = s * (0.30 + 0.07 * t);
        const r = robeR(y, th) + 0.011;
        pts.push([th, y, r]);
      }
      S(gridGeo(3, 14, (u, v) => {
        const i = Math.round(v * 14);
        const [th0, y0, r0] = pts[i];
        const th = th0 + (u - 0.5) * 0.115;
        const r = robeR(y0, th) + 0.010;
        return [Math.sin(th) * r + SWAY(y0), y0, Math.cos(th) * r * ZS];
      }, { closed: false }));
      // gold orphrey down the middle + fringe
      for (const t of [0.0]) { /* placeholder */ }
      const yEnd = 0.165;
      const thE = s * 0.37;
      const rE = robeR(yEnd, thE) + 0.012;
      const ex = Math.sin(thE) * rE + SWAY(yEnd), ez = Math.cos(thE) * rE * ZS;
      for (const d of [-0.018, 0, 0.018]) {
        G(new THREE.SphereGeometry(0.006, 5, 4), M(ex + Math.cos(thE) * d, yEnd - 0.020, ez - Math.sin(thE) * d));
      }
    }
  }

  /* ================================================================ */
  /*  Variant assembly                                                */
  /* ================================================================ */
  if (variant === 'king') {
    addCrown(0.068, { arches: true, points: 8, bandH: 0.050, yb: 0.050 });
    // +x hand holds the sceptre; -x hand rests on the sword pommel
    addSleeve(V(0.126, 0.782, 0.004), V(0.188, 0.650, 0.026), V(0.204, 0.560, 0.082));
    addHand(V(0.204, 0.552, 0.100), V(0, -1, 0.10), 'fist', 1);
    addSceptre(0.204, 0.100);
    addSleeve(V(-0.126, 0.782, 0.004), V(-0.190, 0.655, 0.020), V(-0.180, 0.570, 0.066));
    addHand(V(-0.186, 0.556, 0.070), V(0, -1, 0.08), 'fist', -1);
    addSword();
    addBelt();
  } else if (variant === 'bishop') {
    addMitre();
    // +x hand holds the crozier; -x hand supports a book against the chest
    addSleeve(V(0.126, 0.782, 0.004), V(0.186, 0.662, 0.045), V(0.202, 0.618, 0.098));
    addHand(V(0.202, 0.612, 0.118), V(0, -1, 0.08), 'fist', 1);
    addCrozier(0.202, 0.118);
    addSleeve(V(-0.126, 0.782, 0.004), V(-0.170, 0.655, 0.070), V(-0.112, 0.625, 0.148));
    addHand(V(-0.106, 0.620, 0.162), V(0.35, 0.55, 0.75), 'open', 1);
    addBook(-0.042, 0.645, 0.178, 0.16, -0.30, 0.10);
    addStola();
    addBelt();
  } else if (variant === 'saint') {
    addHalo(0.113);
    // both hands carry the book at chest height
    addSleeve(V(0.126, 0.782, 0.004), V(0.158, 0.652, 0.078), V(0.074, 0.612, 0.166));
    addHand(V(0.066, 0.606, 0.180), V(-0.55, 0.35, 0.75), 'open', 1);
    addSleeve(V(-0.126, 0.782, 0.004), V(-0.158, 0.652, 0.078), V(-0.074, 0.612, 0.166));
    addHand(V(-0.066, 0.606, 0.180), V(0.55, 0.35, 0.75), 'open', -1);
    addBook(0, 0.640, 0.192, 0.0, -0.34, 0.0, 0.145, 0.185, 0.050);
    addStola();
    addBelt();
  } else if (variant === 'madonna') {
    addVeil();
    addHalo(0.113);
    addCrown(0.084, { arches: false, points: 6, bandH: 0.038, yb: 0.050 });
    // -x arm cradles the Child; +x hand rests near the Child
    addSleeve(V(-0.126, 0.782, 0.004), V(-0.164, 0.628, 0.082), V(-0.082, 0.560, 0.158));
    addHand(V(-0.064, 0.562, 0.162), V(0.85, 0.10, 0.25), 'open', -1);
    addSleeve(V(0.126, 0.782, 0.004), V(0.140, 0.642, 0.078), V(0.042, 0.616, 0.146));
    addHand(V(0.026, 0.618, 0.152), V(-0.80, 0.25, 0.45), 'open', 1);
    addChild();
    addBelt();
  } else {
    // angel
    addHalo(0.108);
    addWing(-1);
    addWing(1);
    // praying hands
    addSleeve(V(0.126, 0.782, 0.004), V(0.148, 0.658, 0.086), V(0.030, 0.652, 0.152));
    addHand(V(0.011, 0.666, 0.158), V(-0.06, 1, 0.25), 'open', 1);
    addSleeve(V(-0.126, 0.782, 0.004), V(-0.148, 0.658, 0.086), V(-0.030, 0.652, 0.152));
    addHand(V(-0.011, 0.666, 0.158), V(0.06, 1, 0.25), 'open', -1);
    addBelt();
  }

  return {
    stone: mergeParts(stone),
    gold: gold.length ? mergeParts(gold) : null,
  };
}
