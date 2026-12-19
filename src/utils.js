import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ------------------------------------------------------------------ */
/*  Math / transform helpers                                           */
/* ------------------------------------------------------------------ */

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scl = new THREE.Vector3();

/** Compose a matrix (yaw applied first in world sense: R = Ry * Rx * Rz). */
export function M(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _pos.set(x, y, z);
  _euler.set(rx, ry, rz, 'YXZ');
  _quat.setFromEuler(_euler);
  _scl.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_pos, _quat, _scl);
}

const _IDENTITY = new THREE.Matrix4();

export function mul(a, b) {
  return new THREE.Matrix4().multiplyMatrices(a, b || _IDENTITY);
}

export function yawFromNormal(nx, nz) {
  return Math.atan2(nx, nz);
}

/* ------------------------------------------------------------------ */
/*  Geometry normalisation / merging                                   */
/* ------------------------------------------------------------------ */

function normalise(geometry) {
  let g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}

/** Merge a list of { geo, matrix? } into a single non-indexed geometry. */
export function mergeParts(parts) {
  const list = [];
  for (const p of parts) {
    const geo = p.isBufferGeometry ? p : p.geo;
    let g = normalise(geo);
    if (p.matrix) g.applyMatrix4(p.matrix);
    list.push(g);
  }
  if (list.length === 1) return list[0];
  const merged = mergeGeometries(list, false);
  if (!merged) throw new Error('mergeGeometries failed');
  return merged;
}

/** world-space tri-planar (box) UV projection — meters * scale */
export function applyBoxUV(geometry, scale = 0.25) {
  const pos = geometry.attributes.position;
  let nor = geometry.attributes.normal;
  if (!nor) { geometry.computeVertexNormals(); nor = geometry.attributes.normal; }
  const uv = new Float32Array(pos.count * 2);
  const p = pos.array, n = nor.array;
  for (let i = 0, j = 0; i < pos.count; i++, j += 2) {
    const nx = Math.abs(n[i * 3]), ny = Math.abs(n[i * 3 + 1]), nz = Math.abs(n[i * 3 + 2]);
    if (nx >= ny && nx >= nz) {
      uv[j] = p[i * 3 + 2] * scale; uv[j + 1] = p[i * 3 + 1] * scale;
    } else if (ny >= nz) {
      uv[j] = p[i * 3] * scale; uv[j + 1] = p[i * 3 + 2] * scale;
    } else {
      uv[j] = p[i * 3] * scale; uv[j + 1] = p[i * 3 + 1] * scale;
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* ------------------------------------------------------------------ */
/*  Buckets: accumulate geometry per material, merge once              */
/* ------------------------------------------------------------------ */

export class Bucket {
  constructor(name, { project = true, uvScale = 0.25, castShadow = true, receiveShadow = true } = {}) {
    this.name = name;
    this.items = [];
    this.project = project;
    this.uvScale = uvScale;
    this.castShadow = castShadow;
    this.receiveShadow = receiveShadow;
  }
  add(geometry, matrix = null) {
    let g = normalise(geometry);
    if (matrix) g.applyMatrix4(matrix);
    this.items.push(g);
    return this;
  }
  build(material) {
    const merged = this.items.length === 1 ? this.items[0] : mergeGeometries(this.items, false);
    if (!merged) throw new Error('Bucket merge failed: ' + this.name);
    if (this.project) applyBoxUV(merged, this.uvScale);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = this.name;
    mesh.castShadow = this.castShadow;
    mesh.receiveShadow = this.receiveShadow;
    this.items.length = 0;
    return mesh;
  }
}

/* ------------------------------------------------------------------ */
/*  Pointed gothic arch helpers                                        */
/* ------------------------------------------------------------------ */

export function archParams(w, h, riseOverride) {
  const rise = Math.min(riseOverride ?? 0.8660254 * w, h - 0.25);
  const spring = h - rise;
  const a = (rise * rise - w * w / 4) / w;
  const r = a + w / 2;
  const ang = Math.atan2(rise, -a);
  return { rise, spring, a, r, ang };
}

/**
 * Append a pointed-arch contour to a Path/Shape.
 * Base sits at `bottom`, apex at `top`, width `w`, centred on cx.
 * clockwise=false -> CCW outline (shape), true -> CW (hole).
 */
export function pointedContour(path, w, bottom, top, cx = 0, clockwise = false) {
  const { rise, spring, a, r, ang } = archParams(w, top - bottom);
  const s = bottom + spring;
  if (!clockwise) {
    path.moveTo(cx - w / 2, bottom);
    path.lineTo(cx + w / 2, bottom);
    path.lineTo(cx + w / 2, s);
    path.absarc(cx - a, s, r, 0, Math.PI - ang, false);
    path.absarc(cx + a, s, r, ang, Math.PI, false);
    path.lineTo(cx - w / 2, bottom);
  } else {
    path.moveTo(cx - w / 2, bottom);
    path.lineTo(cx - w / 2, s);
    path.absarc(cx + a, s, r, Math.PI, ang, true);
    path.absarc(cx - a, s, r, Math.PI - ang, 0, true);
    path.lineTo(cx + w / 2, bottom);
    path.lineTo(cx - w / 2, bottom);
  }
  path.closePath();
  return path;
}

export function pointedHole(w, bottom, top, cx = 0) {
  const p = new THREE.Path();
  pointedContour(p, w, bottom, top, cx, true);
  return p;
}

export function pointedShape(w, bottom, top, cx = 0) {
  const s = new THREE.Shape();
  pointedContour(s, w, bottom, top, cx, false);
  return s;
}

export function circleHole(cx, cy, r, clockwise = true) {
  const p = new THREE.Path();
  p.absarc(cx, cy, r, 0, Math.PI * 2, clockwise);
  p.closePath();
  return p;
}

/** Glass plane (pointed arch) with 0..1 UVs, bottom centre at origin. */
export function pointedGlassGeo(w, h) {
  const shape = pointedShape(w, 0, h);
  const geo = new THREE.ShapeGeometry(shape, 18);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  }
  uv.needsUpdate = true;
  return geo;
}

/** Rectangular panel with pointed / circular holes, extruded along +Z. */
export function panelGeo(width, height, thickness, holes = [], curveSegments = 10) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();
  for (const h of holes) shape.holes.push(h);
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments, steps: 1,
  });
}

/**
 * Decorative stone ring around a pointed opening.
 * Inner opening: width w, height h (bottom 0, apex h).
 */
export function archRingGeo(w, h, border, depth = 0.28, curveSegments = 12) {
  const outerW = w + 2 * border;
  const outerTop = h + 1.15 * border;
  const outerBottom = -0.55 * border;
  const shape = pointedShape(outerW, outerBottom, outerTop);
  shape.holes.push(pointedHole(w, 0, h));
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, curveSegments, steps: 1,
  });
}

/** Triangular gable wall with optional circular hole, extruded along +Z. */
export function gableGeo(width, height, thickness, hole = null, curveSegments = 24) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(0, height);
  shape.closePath();
  if (hole) shape.holes.push(circleHole(hole.cx, hole.cy, hole.r));
  return new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: false, curveSegments, steps: 1,
  });
}

/** Generic horizontal band screen with evenly spaced pointed-arch openings.
 *  width x height (y 0..height), extruded +Z from 0..thickness. */
export function arcadeScreenGeo(width, height, thickness, count, archW, archBottom, archHeight, curveSegments = 8) {
  const holes = [];
  const step = width / count;
  for (let i = 0; i < count; i++) {
    const cx = -width / 2 + step * (i + 0.5);
    holes.push(pointedHole(archW, archBottom, archBottom + archHeight, cx));
  }
  return panelGeo(width, height, thickness, holes, curveSegments);
}

/* ------------------------------------------------------------------ */
/*  Small primitive helpers                                            */
/* ------------------------------------------------------------------ */

export function boxGeo(w, h, d, x = 0, y = 0, z = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

export function cylGeo(rTop, rBot, h, seg = 12, x = 0, y = 0, z = 0) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, false);
  g.translate(x, y, z);
  return g;
}

export function torusGeo(radius, tube, radial = 6, tubular = 28, x = 0, y = 0, z = 0) {
  const g = new THREE.TorusGeometry(radius, tube, radial, tubular);
  g.translate(x, y, z);
  return g;
}

export function sphereGeo(r, x = 0, y = 0, z = 0, ws = 10, hs = 8) {
  const g = new THREE.SphereGeometry(r, ws, hs);
  g.translate(x, y, z);
  return g;
}

export function coneGeo(r, h, seg = 8, x = 0, y = 0, z = 0) {
  const g = new THREE.ConeGeometry(r, h, seg, 1);
  g.translate(x, y, z);
  return g;
}

/** Octagonal / n-sided pyramid with flat faces (apex at y0+h). */
export function pyramidGeo(radius, height, sides = 8, rotation = Math.PI / sides) {
  const pos = [];
  const uv = [];
  const nr = [];
  const y0 = 0, y1 = height;
  for (let i = 0; i < sides; i++) {
    const a0 = rotation + (i / sides) * Math.PI * 2;
    const a1 = rotation + ((i + 1) / sides) * Math.PI * 2;
    const p0 = [Math.sin(a0) * radius, y0, Math.cos(a0) * radius];
    const p1 = [Math.sin(a1) * radius, y0, Math.cos(a1) * radius];
    const apex = [0, y1, 0];
    // flat normal
    const vA = new THREE.Vector3(p1[0] - p0[0], 0, p1[2] - p0[2]);
    const vB = new THREE.Vector3(apex[0] - p0[0], apex[1] - p0[1], apex[2] - p0[2]);
    const n = new THREE.Vector3().crossVectors(vB, vA).normalize();
    for (const p of [p0, apex, p1]) {
      pos.push(...p); nr.push(n.x, n.y, n.z); uv.push(0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Open n-sided truncated cone shell (drum) with flat faces, base at y=0. */
export function drumGeo(rTop, rBot, height, sides = 8, rotation = Math.PI / sides) {
  const pos = [], uv = [], nr = [];
  for (let i = 0; i < sides; i++) {
    const a0 = rotation + (i / sides) * Math.PI * 2;
    const a1 = rotation + ((i + 1) / sides) * Math.PI * 2;
    const b0 = [Math.sin(a0) * rBot, 0, Math.cos(a0) * rBot];
    const b1 = [Math.sin(a1) * rBot, 0, Math.cos(a1) * rBot];
    const t0 = [Math.sin(a0) * rTop, height, Math.cos(a0) * rTop];
    const t1 = [Math.sin(a1) * rTop, height, Math.cos(a1) * rTop];
    const vA = new THREE.Vector3(b1[0] - b0[0], b1[1] - b0[1], b1[2] - b0[2]);
    const vB = new THREE.Vector3(t0[0] - b0[0], t0[1] - b0[1], t0[2] - b0[2]);
    const n = new THREE.Vector3().crossVectors(vB, vA).normalize();
    for (const p of [b0, t0, t1, b0, t1, b1]) {
      pos.push(...p); nr.push(n.x, n.y, n.z); uv.push(0, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Cap a cone / pyramid with a horizontal base disc (for solid look from below). */
export function discGeo(radius, sides = 24) {
  const g = new THREE.CircleGeometry(radius, sides);
  g.rotateX(Math.PI / 2);
  return g;
}

/* ------------------------------------------------------------------ */
/*  Misc                                                               */
/* ------------------------------------------------------------------ */

export function seededRandom(seed = 1) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
