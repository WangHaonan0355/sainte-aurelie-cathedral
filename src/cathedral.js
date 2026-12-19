import * as THREE from 'three';
import {
  M, mul, yawFromNormal,
  pointedGlassGeo, pointedHole, pointedShape, panelGeo, circleHole,
  gableGeo, arcadeScreenGeo, boxGeo, cylGeo, torusGeo, sphereGeo, coneGeo,
  pyramidGeo, drumGeo, archParams, archRingGeo, mergeParts,
} from './utils.js';
import {
  addWindow, addRose, addPortal, addStatue, addReliefFigure, addPinnacle,
  addSpire, addLucarne, addCross, addGargoyle, addVaultBay, addHalfDome,
} from './parts.js';

/* Layout constants (metres) */
export const DIM = {
  FACE_Z: 40.0,
  TOWER: { cx: 12.2, cz: 36.0, halfW: 4.7, halfD: 4.6, front: 40.6, back: 31.4, top: 58.6, spireH: 28.2, spireR: 4.3 },
  CENTER: { halfW: 7.5, wallTop: 25.9, roseY: 20.4, roseR: 4.45, openGalleryTop: 31.0, gableApex: 38.6 },
  GALLERY: { y0: 9.35, h: 5.4, zFront: 41.05, width: 33.7, count: 24 },
  NAVE: { z0: 31.2, z1: -3.8, bays: 6 },
  CHOIR: { z0: -16.4, z1: -34.0, bays: 3 },
  TRANSEPT: { zc: -10.1, halfW: 6.3, endX: 26.2, wallH: 33.8 },
  HIGH_WALL: { xOut: 7.9, xIn: 7.1, y0: 20.9, top: 33.9, thick: 0.8 },
  AISLE: { xOut: 14.2, top: 14.2, thick: 0.8 },
  ROOF: { eaveY: 33.55, ridgeY: 44.05, halfSpan: 8.1 },
  PIER: { x: 15.5, top: 21.3 },
  APSE: { zc: -34.0, highOut: 8.9, highThick: 0.85, ambOut: 14.1, ambThick: 0.8, pierR: 16.2 },
  VAULT: { spring: 21.4, crown: 33.0, rise: 11.6, span: 14.1 },
  CROSSING: { zc: -10.1 },
};

/* ================================================================== */
/*  Small local helpers                                                */
/* ================================================================== */

function addFacePanel(ctx, bucket, { faceX, faceY0, faceZ, yaw, width, height, thickness, holes = [], curveSegments = 10, materialBucket = bucket }) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw);
  const geo = panelGeo(width, height, thickness, holes, curveSegments);
  ctx.add(materialBucket, geo, M(faceX - nx * thickness, faceY0, faceZ - nz * thickness, 0, yaw, 0));
}

function faceBox(ctx, bucket, faceX, faceZ, yaw, w, h, d, lx, ly, lz, rx = 0, ry = 0, rz = 0) {
  const base = M(faceX, 0, faceZ, 0, yaw, 0);
  ctx.add(bucket, new THREE.BoxGeometry(w, h, d), mul(base, M(lx, ly, lz, rx, ry, rz)));
}

function facePoint(faceX, faceZ, yaw, lx) {
  return [faceX + Math.cos(yaw) * lx, faceZ - Math.sin(yaw) * lx];
}

/* ================================================================== */
/*  West facade                                                        */
/* ================================================================== */

function buildFacade(ctx) {
  const { CENTER, GALLERY, FACE_Z } = DIM;

  /* --- central wall with rose + flanking lancet holes --- */
  const holes = [circleHole(0, CENTER.roseY, CENTER.roseR)];
  for (const sx of [-1, 1]) holes.push(pointedHole(1.15, 17.65, 24.15, sx * 5.95));
  addFacePanel(ctx, 'ashlar', {
    faceX: 0, faceY0: 0, faceZ: FACE_Z, yaw: 0, width: 15.0, height: CENTER.wallTop,
    thickness: 1.4, holes, curveSegments: 20,
  });

  /* --- great rose window --- */
  addRose(ctx, 0, CENTER.roseY, FACE_Z, 0, CENTER.roseR, { bucket: 'roseMain', recess: 0.5, glowRing: 1 });

  /* --- flanking lancets --- */
  [-1, 1].forEach((sx, i) => {
    addWindow(ctx, sx * 5.95, 17.65, FACE_Z, 0, {
      w: 1.15, h: 6.5, type: 'one', glassBucket: i ? 'glassB' : 'glassA',
      border: 0.23, recess: 0.55, transom: 1.8, hood: false,
    });
  });

  /* --- string course above gallery --- */
  ctx.add('trim', new THREE.BoxGeometry(15.3, 0.22, 0.38), M(0, 15.28, FACE_Z - 0.05));

  /* --- Gallery of Kings --- */
  buildGalleryOfKings(ctx, GALLERY.y0, GALLERY.width, GALLERY.zFront);

  /* --- open arcade gallery --- */
  const gy0 = CENTER.wallTop, gh = 5.1, gW = 15.0, gCount = 7, gStep = gW / gCount;
  const screen = arcadeScreenGeo(gW, gh, 0.5, gCount, 1.5, 0.55, 3.9, 10);
  ctx.add('ashlar', screen, M(0, gy0, 39.98));
  // rails
  ctx.add('trim', new THREE.BoxGeometry(15.5, 0.24, 0.86), M(0, gy0 + 0.13, 40.18));
  ctx.add('trim', new THREE.BoxGeometry(15.55, 0.32, 0.94), M(0, gy0 + gh - 0.02, 40.2));
  for (let i = 0; i <= gCount; i++) {
    const px = -gW / 2 + gStep * i;
    ctx.add('trim', cylGeo(0.095, 0.115, 4.42, 10), M(px, gy0 + 0.55 + 2.21, 40.55));
    ctx.add('trim', new THREE.BoxGeometry(0.24, 0.14, 0.26), M(px, gy0 + 0.48, 40.55));
    ctx.add('trim', new THREE.BoxGeometry(0.26, 0.15, 0.28), M(px, gy0 + 0.55 + 4.44, 40.55));
  }
  // quatrefoil balustrade in the open gallery (small discs behind the colonnade)
  for (let i = 0; i < gCount; i++) {
    const px = -gW / 2 + gStep * (i + 0.5);
    ctx.add('trim', torusGeo(0.24, 0.055, 5, 14), M(px, gy0 + 1.05, 40.52));
    ctx.add('trim', new THREE.BoxGeometry(0.72, 0.10, 0.2), M(px, gy0 + 0.66, 40.52));
  }

  /* --- gable over the gallery --- */
  const gbY0 = CENTER.openGalleryTop, gbH = 7.6, gbW = 15.0;
  const gable = gableGeo(gbW, gbH, 0.5, { cx: 0, cy: 4.35, r: 0.92 }, 28);
  ctx.add('ashlar', gable, M(0, gbY0, 40.08));
  addRose(ctx, 0, gbY0 + 4.35, 40.58, 0, 0.92, { bucket: 'roseSmall', recess: 0.30 });
  // base cornice of gable
  ctx.add('trim', new THREE.BoxGeometry(15.6, 0.32, 1.1), M(0, gbY0 + 0.02, 40.2));
  // coping along slopes + crockets
  const slopeLen = Math.hypot(gbW / 2, gbH), sAng = Math.atan2(gbH, gbW / 2);
  for (const s of [-1, 1]) {
    ctx.add('trim', new THREE.BoxGeometry(slopeLen + 0.2, 0.32, 0.72),
      M(s * gbW / 4, gbY0 + gbH / 2 + 0.14, 40.4, 0, 0, -s * sAng));
    for (let k = 1; k <= 8; k++) {
      const t = k / 9.2;
      const px = s * (gbW / 2) * (1 - t), py = gbY0 + gbH * t + 0.26;
      ctx.add('trim', coneGeo(0.14, 0.46, 4, 0, 0.21, 0), M(px, py, 40.68, -0.75, 0, s * 0.45));
    }
  }
  // apex finial
  addCross(ctx, 0, gbY0 + gbH - 0.05, 40.36, 0.78, 'gold');
  // gable corner pinnacles
  for (const s of [-1, 1]) addPinnacle(ctx, s * 6.82, gbY0 - 0.05, 40.3, 0.82, 5.35, 0);

  /* --- statues on the gable: Madonna & two angels --- */
  // pedestal
  ctx.add('trim', new THREE.BoxGeometry(1.05, 0.62, 0.86), M(0, gbY0 + 0.38, 40.92));
  ctx.add('trim', new THREE.BoxGeometry(1.3, 0.18, 1.05), M(0, gbY0 + 0.10, 40.92));
  addStatue(ctx, 0, gbY0 + 0.68, 40.95, 0, 2.42, 'madonna');
  for (const s of [-1, 1]) {
    ctx.add('trim', new THREE.BoxGeometry(0.7, 0.26, 0.62), M(s * 1.55, gbY0 + 0.26, 40.86));
    addStatue(ctx, s * 1.55, gbY0 + 0.38, 40.9, s * -0.08, 1.45, 'angel');
  }

  /* --- portals --- */
  addPortal(ctx, 0, FACE_Z, 0, {
    w0: 4.4, h0: 7.2, layers: 4, b: 0.46, stepZ: 0.16, z0: 0.24,
    trumeauVariant: 'madonna', trumeauScale: 2.02, figureVariant: 'saint', angelVariant: 'angel',
  });
  for (const s of [-1, 1]) {
    addPortal(ctx, s * DIM.TOWER.cx, DIM.TOWER.front, 0, {
      w0: 3.5, h0: 6.9, layers: 4, b: 0.40, stepZ: 0.15, z0: 0.24,
      trumeauVariant: 'saint', trumeauScale: 2.28, figureVariant: 'king', angelVariant: 'angel',
    });
  }

  /* --- monumental buttresses flanking the central portal --- */
  for (const s of [-1, 1]) {
    const bx = s * 6.48;
    // stepped tiers, front z about 40.86 (behind the gallery band)
    ctx.add('ashlar', new THREE.BoxGeometry(1.55, 9.0, 1.0), M(bx, 4.5, 40.42));
    ctx.add('trim', new THREE.BoxGeometry(1.8, 0.32, 1.16), M(bx, 9.16, 40.44));
    ctx.add('ashlar', new THREE.BoxGeometry(1.28, 15.2, 0.86), M(bx, 16.92, 40.38));
    ctx.add('ashlar', new THREE.BoxGeometry(1.05, 6.3, 0.78), M(bx, 27.68, 40.34));
    ctx.add('trim', new THREE.BoxGeometry(1.5, 0.3, 1.02), M(bx, 24.62, 40.38));
    ctx.add('trim', new THREE.BoxGeometry(1.3, 0.28, 0.95), M(bx, 30.86, 40.34));
    // niche with statue
    ctx.add('dark', pointedGlassGeo(0.72, 2.9), M(bx, 15.1, 40.815));
    ctx.add('trim', archRingGeo(0.72, 2.9, 0.14, 0.2, 10), M(bx, 15.1, 40.80));
    addStatue(ctx, bx, 15.33, 40.92, 0, 1.68, s < 0 ? 'king' : 'bishop');
    // pinnacle
    addPinnacle(ctx, bx, 31.0, 40.3, 0.9, 5.25, 0);
  }

  /* --- west block roof (continues nave roof up to the facade) --- */
}

function buildGalleryOfKings(ctx, y0, width, zFront) {
  const h = DIM.GALLERY.h, count = DIM.GALLERY.count, step = width / count;
  const archW = 1.04, archBottom = 0.72, archH = 3.45;
  // backing plate
  ctx.add('dark', new THREE.BoxGeometry(width - 0.04, h - 0.1, 0.06), M(0, y0 + h / 2, zFront - 0.04));
  // deep supporting course below + cornice above
  ctx.add('ashlar', new THREE.BoxGeometry(width + 0.1, 0.4, 1.14), M(0, y0 - 0.16, 40.56));
  ctx.add('trim', new THREE.BoxGeometry(width + 0.3, 0.22, 1.2), M(0, y0 + 0.05, 40.56));
  ctx.add('trim', new THREE.BoxGeometry(width + 0.42, 0.42, 1.46), M(0, y0 + h + 0.15, 40.66));
  ctx.add('trim', new THREE.BoxGeometry(width + 0.56, 0.16, 1.56), M(0, y0 + h + 0.42, 40.68));
  // pierced screen
  const screen = arcadeScreenGeo(width, h, 0.42, count, archW, archBottom, archH, 10);
  ctx.add('ashlar', screen, M(0, y0, zFront - 0.42));

  for (let i = 0; i < count; i++) {
    const cx = -width / 2 + step * (i + 0.5);
    const variants = ['king', 'king', 'bishop', 'king', 'saint', 'king', 'bishop', 'king', 'saint', 'king'];
    const variant = variants[i % variants.length];
    const sc = 2.56 + (i % 3) * 0.055;
    addStatue(ctx, cx, y0 + 0.76, zFront + 0.045, 0, sc, variant);
  }
  // colonnettes at every pier
  for (let i = 0; i <= count; i++) {
    const px = -width / 2 + step * i;
    ctx.add('trim', cylGeo(0.075, 0.085, 3.28, 8), M(px, y0 + 2.38, zFront + 0.055));
    ctx.add('trim', new THREE.BoxGeometry(0.22, 0.16, 0.24), M(px, y0 + 0.76, zFront + 0.055));
    ctx.add('trim', new THREE.BoxGeometry(0.2, 0.13, 0.22), M(px, y0 + 4.06, zFront + 0.055));
  }
  // trefoil cusps under the cornice
  for (let i = 0; i < count; i++) {
    const cx = -width / 2 + step * (i + 0.5);
    ctx.add('trim', torusGeo(0.19, 0.05, 5, 12), M(cx, y0 + 4.62, zFront - 0.02));
  }
}

/* ================================================================== */
/*  West towers                                                        */
/* ================================================================== */

function buildTowers(ctx) {
  const T = DIM.TOWER;
  const glassChoices = ['glassA', 'glassB', 'glassC'];

  for (const sgn of [-1, 1]) {
    const cx = sgn * T.cx, cz = T.cz;
    const faces = [
      { yaw: 0, fx: cx, fz: T.front, isFront: true },
      { yaw: Math.PI, fx: cx, fz: T.back, isFront: false },
      { yaw: Math.PI / 2, fx: cx + T.halfW, fz: cz, isFront: false, side: 1 },
      { yaw: -Math.PI / 2, fx: cx - T.halfW, fz: cz, isFront: false, side: -1 },
    ];

    // face window hole specs (local x, w, bottom, apex)
    const lowers = [{ cx: -1.75, w: 1.45, b: 16.3, a: 23.9 }, { cx: 1.75, w: 1.45, b: 16.3, a: 23.9 }];
    const uppers = [{ cx: -1.75, w: 1.75, b: 32.2, a: 41.9 }, { cx: 1.75, w: 1.75, b: 32.2, a: 41.9 }];
    const belfry = [{ cx: -1.9, w: 2.45, b: 45.4, a: 55.2 }, { cx: 1.9, w: 2.45, b: 45.4, a: 55.2 }];

    faces.forEach((face, fi) => {
      const { yaw, fx, fz } = face;
      const holes = [];
      for (const h of [...lowers, ...uppers, ...belfry]) holes.push(pointedHole(h.w, h.b, h.a, h.cx));
      addFacePanel(ctx, 'ashlar', {
        faceX: fx, faceY0: 0, faceZ: fz, yaw, width: T.halfW * 2, height: T.top,
        thickness: 1.4, holes, curveSegments: 10,
      });

      // lower lancets
      lowers.forEach((h, i) => {
        const [wx, wz] = facePoint(fx, fz, yaw, h.cx);
        addWindow(ctx, wx, h.b, wz, yaw, {
          w: h.w, h: h.a - h.b, type: 'one', glassBucket: glassChoices[(fi + i + (sgn > 0 ? 1 : 0)) % 3],
          border: 0.24, recess: 0.52, transom: 1.7, hood: false,
        });
      });
      // upper twin lancets
      uppers.forEach((h, i) => {
        const [wx, wz] = facePoint(fx, fz, yaw, h.cx);
        addWindow(ctx, wx, h.b, wz, yaw, {
          w: h.w, h: h.a - h.b, type: 'two', glassBucket: glassChoices[(fi + i + 2) % 3],
          border: 0.26, recess: 0.52, transom: 2.0, hood: false,
        });
      });
      // belfry louvred openings
      belfry.forEach((h, i) => {
        addBelfryOpening(ctx, fx, fz, yaw, h);
      });

      // dark + pierced arcade band (25.78 .. 30.9)
      const bandY = 25.8, bandH = 5.08, bandW = 8.7;
      faceBox(ctx, 'dark', fx, fz, yaw, bandW, bandH, 0.05, 0, bandY + bandH / 2, 0.035);
      const arc = arcadeScreenGeo(bandW, bandH, 0.34, 5, 1.08, 0.70, 3.55, 8);
      ctx.add('ashlar', arc, mul(M(fx, 0, fz, 0, yaw, 0), M(0, bandY, 0.05)));
      const stepA = bandW / 5;
      for (let k = 0; k <= 5; k++) {
        const lx = -bandW / 2 + stepA * k;
        ctx.add('trim', cylGeo(0.07, 0.08, 3.35, 8), mul(M(fx, 0, fz, 0, yaw, 0), M(lx, bandY + 2.42, 0.40)));
        ctx.add('trim', new THREE.BoxGeometry(0.2, 0.14, 0.2), mul(M(fx, 0, fz, 0, yaw, 0), M(lx, bandY + 0.76, 0.40)));
        ctx.add('trim', new THREE.BoxGeometry(0.18, 0.12, 0.2), mul(M(fx, 0, fz, 0, yaw, 0), M(lx, bandY + 4.02, 0.40)));
      }
      // cornice lines of the band
      faceBox(ctx, 'trim', fx, fz, yaw, bandW + 0.3, 0.22, 0.54, 0, bandY - 0.04, 0.22);
      faceBox(ctx, 'trim', fx, fz, yaw, bandW + 0.34, 0.26, 0.6, 0, bandY + bandH + 0.06, 0.24);

      // base blind arcade on non-front faces
      if (!face.isFront) {
        const by = 1.35, bh = 7.4, bw = 7.6;
        faceBox(ctx, 'dark', fx, fz, yaw, bw, bh, 0.05, 0, by + bh / 2, 0.035);
        const bArc = arcadeScreenGeo(bw, bh, 0.36, 3, 1.82, 0.75, 5.1, 10);
        ctx.add('ashlar', bArc, mul(M(fx, 0, fz, 0, yaw, 0), M(0, by, 0.05)));
        for (let k = 0; k <= 3; k++) {
          const lx = -bw / 2 + (bw / 3) * k;
          ctx.add('trim', cylGeo(0.085, 0.095, 4.95, 8), mul(M(fx, 0, fz, 0, yaw, 0), M(lx, by + 3.28, 0.42)));
        }
        faceBox(ctx, 'trim', fx, fz, yaw, bw + 0.34, 0.28, 0.62, 0, by + bh + 0.05, 0.25);
      }
    });

    // corners & buttress strips
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = cx + sx * T.halfW, pz = cz + sz * T.halfD;
      ctx.add('ashlar', new THREE.BoxGeometry(2.0, 1.8, 2.0), M(px, 0.9, pz));
      ctx.add('ashlar', new THREE.BoxGeometry(1.72, 22.4, 1.72), M(px, 12.9, pz));
      ctx.add('trim', new THREE.BoxGeometry(1.9, 0.34, 1.9), M(px, 24.1, pz));
      ctx.add('ashlar', new THREE.BoxGeometry(1.42, 19.6, 1.42), M(px, 34.05, pz));
      ctx.add('trim', new THREE.BoxGeometry(1.66, 0.32, 1.66), M(px, 43.9, pz));
      ctx.add('ashlar', new THREE.BoxGeometry(1.18, 14.9, 1.18), M(px, 51.35, pz));
      // slim corner shafts with little capitals
      for (const [ox, oz] of [[sx, 0], [0, sz]]) {
        ctx.add('trim', cylGeo(0.11, 0.13, 20.8, 8), M(px + ox * 0.5, 13.2, pz + oz * 0.5));
        ctx.add('trim', new THREE.BoxGeometry(0.34, 0.2, 0.34), M(px + ox * 0.5, 23.75, pz + oz * 0.5));
      }
    }

    // horizontal string courses wrapping the shaft
    for (const [y, h, over] of [[15.18, 0.28, 0.2], [25.72, 0.3, 0.22], [44.02, 0.34, 0.24], [57.25, 0.62, 0.42], [58.85, 0.34, 0.36]]) {
      ctx.add('trim', new THREE.BoxGeometry(T.halfW * 2 + 2 * over, h, T.halfD * 2 + 2 * over), M(cx, y, cz));
    }
    // main top cornice block
    ctx.add('trim', new THREE.BoxGeometry(10.3, 0.5, 10.1), M(cx, 58.25, cz));

    // parapet screens around top
    const py0 = 58.6, ph = 1.42, pW = 9.02, pThick = 0.3;
    const pFaces = [
      { yaw: 0, fx: cx, fz: cz + T.halfD - 0.1 },
      { yaw: Math.PI, fx: cx, fz: cz - T.halfD + 0.1 },
      { yaw: Math.PI / 2, fx: cx + T.halfW - 0.1, fz: cz },
      { yaw: -Math.PI / 2, fx: cx - T.halfW + 0.1, fz: cz },
    ];
    for (const f of pFaces) {
      const scr = arcadeScreenGeo(pW, ph, pThick, 5, 0.76, 0.17, 1.07, 8);
      ctx.add('trim', scr, mul(M(f.fx, 0, f.fz, 0, f.yaw, 0), M(0, py0, -pThick / 2)));
      faceBox(ctx, 'trim', f.fx, f.fz, f.yaw, pW + 0.4, 0.14, 0.46, 0, py0 + ph + 0.03, 0);
    }
    // corner posts + pinnacles
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = cx + sx * (T.halfW - 0.05), pz = cz + sz * (T.halfD - 0.05);
      ctx.add('trim', new THREE.BoxGeometry(1.2, ph + 0.2, 1.2), M(px, py0 + (ph + 0.2) / 2, pz));
      addPinnacle(ctx, px, 58.55, pz, 1.16, 6.55, 0);
    }

    // spire
    const spireY = 58.95;
    addSpire(ctx, {
      x: cx, y: spireY, z: cz, radius: 4.32, height: 28.0, sides: 8,
      crocketStart: 0.07, crocketEnd: 0.95, crocketStep: 1.45, crocketSize: 0.37,
      ribs: true, ribBucket: 'copper', ribRadius: 0.095, crocketBucket: 'roof',
    });
    // spire lucarnes (cardinal faces)
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2;
      const rr = 4.32 * (1 - (60.3 - spireY) / 28.0) - 1.05;
      const fx = cx + Math.sin(a) * rr, fz = cz + Math.cos(a) * rr;
      addLucarne(ctx, M(fx, 60.25, fz, 0, a, 0), 1.48, 2.25, 1.75, 1.15);
    }
    // apex cross + weathercock
    addCross(ctx, cx, spireY + 28.0, cz, 1.02, 'gold', { rooster: true });

    // gargoyles at the 44 m cornice, diagonally outwards
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const yaw = Math.atan2(sx, sz);
      const px = cx + sx * (T.halfW + 0.38), pz = cz + sz * (T.halfD + 0.38);
      addGargoyle(ctx, px, 44.15, pz, yaw, 1.08);
    }
  }
}

function addBelfryOpening(ctx, fx, fz, yaw, h) {
  const base = M(fx, 0, fz, 0, yaw, 0);
  const { w, b: yb, a: ya, cx } = h;
  const ox = cx;
  // helper local add
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(base, local));
  const H = ya - yb;
  const { spring, rise, a, r } = archParams(w, H);
  // dark backing + surround
  add('dark', pointedGlassGeo(w + 0.04, H + 0.03), M(ox, yb, -0.72));
  add('trim', archRingGeo(w, H, 0.28, 0.32, 12), M(ox, yb, -0.06));
  // central colonnette
  add('trim', cylGeo(0.085, 0.1, spring + 0.1, 8), M(ox, yb + (spring + 0.1) / 2, -0.34));
  add('trim', new THREE.BoxGeometry(0.26, 0.14, 0.26), M(ox, yb + 0.05, -0.34));
  add('trim', new THREE.BoxGeometry(0.28, 0.16, 0.28), M(ox, yb + spring + 0.16, -0.34));
  // horizontal louvre slats (wood)
  const slatN = 9;
  for (let i = 0; i < slatN; i++) {
    const ly = 0.6 + i * ((spring - 0.35) / (slatN - 1));
    add('wood', new THREE.BoxGeometry(w * 0.86, 0.085, 0.56), M(ox, yb + ly, -0.34, -0.58, 0, 0));
  }
  // two narrower slats in the arch head
  for (const dy of [0.85, 1.6]) {
    const half = -a + Math.sqrt(Math.max(0.01, r * r - dy * dy));
    const ww = Math.max(0.2, half * 1.55);
    add('wood', new THREE.BoxGeometry(ww, 0.08, 0.5), M(ox, yb + spring + dy, -0.34, -0.58, 0, 0));
  }
}


/* ================================================================== */
/*  Roofs, cresting, supports                                          */
/* ================================================================== */

export function bayLayout(z0, z1, n) {
  const L = (z0 - z1) / n;
  const bounds = [], centers = [];
  for (let i = 0; i <= n; i++) bounds.push(z0 - i * L);
  for (let i = 0; i < n; i++) centers.push(z0 - (i + 0.5) * L);
  return { z0, z1, n, L, bounds, centers };
}

function addRod(ctx, bucket, p0, p1, r, seg = 6) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(r * 0.72, r, len, seg, 1);
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  ctx_addGeo(ctx, bucket, geo, new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
}
function ctx_addGeo(ctx, bucket, geo, matrix) { ctx.add(bucket, geo, matrix); }

function addGableRoofPiece(ctx, { cx, cz, length, halfSpan, eaveY, ridgeY, yaw = 0 }) {
  const rise = ridgeY - eaveY;
  const ang = Math.atan2(rise, halfSpan);
  const slope = Math.hypot(rise, halfSpan);
  const base = M(cx, 0, cz, 0, yaw, 0);
  for (const s of [-1, 1]) {
    const m = mul(base, M(s * halfSpan / 2, eaveY + rise / 2 + 0.08, 0, 0, 0, -s * ang));
    ctx.add('roof', new THREE.BoxGeometry(slope + 0.2, 0.26, length), m);
  }
  // ridge cap & eaves
  ctx.add('copper', new THREE.BoxGeometry(0.46, 0.24, length + 0.08), mul(base, M(0, ridgeY + 0.08, 0)));
  for (const s of [-1, 1]) {
    ctx.add('copper', new THREE.BoxGeometry(0.2, 0.16, length + 0.06), mul(base, M(s * (halfSpan + 0.05), eaveY - 0.02, 0)));
  }
}

function addCresting(ctx, x0, z0, x1, z1, y, { step = 0.92, h = 0.5, skip = null } = {}) {
  const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
  const n = Math.floor(len / step);
  const ux = dx / len, uz = dz / len;
  for (let i = 0; i <= n; i++) {
    const d = (i + 0.5) * step;
    const x = x0 + ux * d, z = z0 + uz * d;
    if (skip && skip(x, z)) continue;
    ctx.add('copper', new THREE.BoxGeometry(0.085, h * 0.68, 0.085), M(x, y + h * 0.34, z));
    const fin = new THREE.ConeGeometry(0.125, h * 0.82, 4, 1);
    fin.rotateY(Math.PI / 4);
    ctx.add('copper', fin, M(x, y + h * 0.68 + h * 0.41, z));
    ctx.add('copper', new THREE.SphereGeometry(0.075, 6, 5), M(x, y + h * 0.68, z));
  }
}

function addButtressPier(ctx, px, pz, nx, nz, variant = 0) {
  const yaw = Math.atan2(nx, nz);
  const base = M(px, 0, pz, 0, yaw, 0);
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(base, local));
  // connecting wing back to aisle wall
  add('ashlar', new THREE.BoxGeometry(1.04, 11.6, 1.9), M(0, 5.8, -1.45));
  // plinth & stepped shaft
  add('ashlar', new THREE.BoxGeometry(2.1, 1.95, 2.05), M(0, 0.975, 0));
  add('trim', new THREE.BoxGeometry(2.24, 0.26, 2.18), M(0, 1.98, 0));
  add('ashlar', new THREE.BoxGeometry(1.56, 9.1, 1.62), M(0, 6.5, 0));
  add('trim', new THREE.BoxGeometry(1.82, 0.3, 1.88), M(0, 11.25, 0));
  add('ashlar', new THREE.BoxGeometry(1.54, 9.1, 1.6), M(0, 15.95, 0));
  add('trim', new THREE.BoxGeometry(1.86, 0.34, 1.9), M(0, 20.56, 0));
  add('trim', new THREE.BoxGeometry(1.95, 0.64, 1.95), M(0, 20.98, 0));
  // engaged shafts
  for (const sx of [-1, 1]) {
    add('trim', cylGeo(0.105, 0.12, 18.3, 8), M(sx * 0.63, 11.35, 0.83));
    add('trim', new THREE.BoxGeometry(0.3, 0.18, 0.3), M(sx * 0.63, 20.4, 0.83));
    add('trim', new THREE.BoxGeometry(0.32, 0.2, 0.32), M(sx * 0.63, 2.25, 0.83));
  }
  // blind niche with statue
  const nY = 13.65, nW = 0.74, nH = 3.1;
  add('dark', pointedGlassGeo(nW, nH), M(0, nY, 0.815));
  add('trim', archRingGeo(nW, nH, 0.14, 0.22, 10), M(0, nY, 0.80));
  add('trim', new THREE.BoxGeometry(1.06, 0.2, 0.55), M(0, nY - 0.08, 0.95));
  const wx = px + nx * 0.93, wz = pz + nz * 0.93;
  const variants = ['king', 'bishop', 'saint', 'king', 'angel'];
  addStatue(ctx, wx, nY + 0.16, wz, yaw, 1.72, variants[variant % variants.length]);
  // pinnacle on top
  addPinnacle(ctx, px, 21.3, pz, 1.08, 5.85, yaw);
  // occasional gargoyle at the top ledge
  if (variant % 2 === 0) {
    addGargoyle(ctx, px + nx * 0.98, 20.9, pz + nz * 0.98, yaw, 0.82);
  }
}

function addFlyer(ctx, fx, fz, yawF, pDist, yAttach = 27.65, yPier = 21.4) {
  const A = new THREE.Vector2(pDist - 0.62, yPier + 1.18);
  const B = new THREE.Vector2(0.32, yAttach);
  const C = new THREE.Vector2(pDist * 0.47, (A.y + B.y) / 2 + 0.95);
  const N = 18, top = [], bot = [];
  const thick = 0.78;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * A.x + 2 * u * t * C.x + t * t * B.x;
    const y = u * u * A.y + 2 * u * t * C.y + t * t * B.y;
    top.push([x, y]); bot.push([x, y - thick]);
  }
  const shape = new THREE.Shape();
  shape.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i <= N; i++) shape.lineTo(top[i][0], top[i][1]);
  for (let i = N; i >= 0; i--) shape.lineTo(bot[i][0], bot[i][1]);
  shape.closePath();
  const depth = 0.62;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1, steps: 1 });
  geo.translate(0, 0, -depth / 2);
  const base = M(fx, 0, fz, 0, yawF, 0);
  ctx.add('ashlar', geo, base);
  // moulded coping along the top curve
  const pts = top.map(p => new THREE.Vector3(p[0], p[1] + 0.03, 0));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.135, 6, false);
  ctx.add('trim', tube, base);
  // little weight turret on the haunch
  ctx.add('trim', new THREE.BoxGeometry(0.42, 0.55, 0.5), mul(base, M(pDist * 0.62, 24.1, 0)));
  ctx.add('trim', coneGeo(0.27, 0.9, 4, 0, 0.45, 0), mul(base, M(pDist * 0.62, 24.38, 0, 0, Math.PI / 4, 0)));

  /* ---- Opus VIII: pierced double flier (openwork) ---- */
  const A2 = new THREE.Vector2(pDist - 0.62, yPier + 0.26);
  const B2 = new THREE.Vector2(0.32, yAttach - 2.15);
  const C2 = new THREE.Vector2(pDist * 0.47, (A2.y + B2.y) / 2 + 0.5);
  const N2 = 16, top2 = [], bot2 = [], thick2 = 0.32;
  for (let i = 0; i <= N2; i++) {
    const t = i / N2, u = 1 - t;
    const x = u * u * A2.x + 2 * u * t * C2.x + t * t * B2.x;
    const y = u * u * A2.y + 2 * u * t * C2.y + t * t * B2.y;
    top2.push([x, y]); bot2.push([x, y - thick2]);
  }
  const shape2 = new THREE.Shape();
  shape2.moveTo(top2[0][0], top2[0][1]);
  for (let i = 1; i <= N2; i++) shape2.lineTo(top2[i][0], top2[i][1]);
  for (let i = N2; i >= 0; i--) shape2.lineTo(bot2[i][0], bot2[i][1]);
  shape2.closePath();
  const geo2 = new THREE.ExtrudeGeometry(shape2, { depth: 0.44, bevelEnabled: false, curveSegments: 1, steps: 1 });
  geo2.translate(0, 0, -0.22);
  ctx.add('ashlar', geo2, base);
  // moulded coping of the lower flier
  const pts2 = top2.map(p => new THREE.Vector3(p[0], p[1] + 0.03, 0));
  ctx.add('trim', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 18, 0.09, 6, false), base);
  // pierced quatrefoils in the spandrel between the two fliers
  const bez = (t, a, b, c) => {
    const u = 1 - t;
    return [u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y];
  };
  for (const t of [0.32, 0.5, 0.68]) {
    const p1 = bez(t, A, B, C), p2 = bez(t, A2, B2, C2);
    const cy = (p1[1] - thick + p2[1]) / 2;
    const gap = (p1[1] - thick) - p2[1];
    if (gap < 0.55) continue;
    const rr = Math.min(0.34, gap * 0.3);
    ctx.add('trim', torusGeo(Math.max(0.2, gap * 0.36), 0.075, 6, 22), mul(base, M(p1[0], cy, 0)));
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.add('trim', torusGeo(rr * 0.62, 0.06, 5, 14), mul(base, M(p1[0] + ox * rr * 0.95, cy + oy * rr * 0.95, 0)));
    }
    ctx.add('trim', sphereGeo(rr * 0.4, 0, 0, 0, 8, 6), mul(base, M(p1[0], cy, 0.02)));
  }
  // a slender upright linking both fliers near mid-span
  {
    const p1 = bez(0.5, A, B, C), p2 = bez(0.5, A2, B2, C2);
    ctx.add('trim', new THREE.BoxGeometry(0.26, Math.max(0.2, (p1[1] - 0.78) - p2[1] + 0.3), 0.5), mul(base, M(p1[0], (p1[1] - 0.78 + p2[1]) / 2, 0)));
  }
}

/* ================================================================== */
/*  Nave & choir exterior                                              */
/* ================================================================== */

const GLASS_SEQ = ['glassA', 'glassB', 'glassC'];

function buildNaveChoirExterior(ctx) {
  const { HIGH_WALL, AISLE, ROOF, PIER } = DIM;
  const N = bayLayout(DIM.NAVE.z0, DIM.NAVE.z1, DIM.NAVE.bays);
  const C = bayLayout(DIM.CHOIR.z0, DIM.CHOIR.z1, DIM.CHOIR.bays);
  let pierVariant = 0;

  const segments = [
    { lay: N, aisleRoof: { zA: 31.55, zB: -3.8 }, kind: 'nave' },
    { lay: C, aisleRoof: { zA: -16.4, zB: -34.0 }, kind: 'choir' },
  ];

  for (const seg of segments) {
    const { lay } = seg;
    lay.centers.forEach((zc, bi) => {
      for (const s of [-1, 1]) {
        const yaw = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        // clerestory wall panel
        addFacePanel(ctx, 'ashlar', {
          faceX: s * HIGH_WALL.xOut, faceY0: HIGH_WALL.y0, faceZ: zc, yaw,
          width: lay.L + 0.015, height: 13.0, thickness: HIGH_WALL.thick,
          holes: [pointedHole(4.3, 2.0, 9.0 + 2.0, 0)], curveSegments: 12,
        });
        addWindow(ctx, s * HIGH_WALL.xOut, HIGH_WALL.y0 + 2.0, zc, yaw, {
          w: 4.3, h: 9.0, type: 'four', glassBucket: GLASS_SEQ[(bi + (seg.kind === 'choir' ? 1 : 0) + (s > 0 ? 0 : 1)) % 3],
          border: 0.36, recess: 0.42, transom: 2.15,
        });
        // continuous high-wall lower strip (inside)
        ctx.add('ashlar', new THREE.BoxGeometry(0.8, 1.45, lay.L + 0.02), M(s * 7.5, 20.175, zc));

        // outer aisle wall panel
        addFacePanel(ctx, 'ashlar', {
          faceX: s * AISLE.xOut, faceY0: 0, faceZ: zc, yaw,
          width: lay.L + 0.015, height: AISLE.top + 0.08, thickness: AISLE.thick,
          holes: [pointedHole(2.4, 3.2, 10.4, 0)], curveSegments: 12,
        });
        addWindow(ctx, s * AISLE.xOut, 3.2, zc, yaw, {
          w: 2.4, h: 7.2, type: 'two', glassBucket: GLASS_SEQ[(bi + (s > 0 ? 2 : 0)) % 3],
          border: 0.3, recess: 0.42, transom: 1.95,
        });
        // exterior plinth
        ctx.add('ashlar', new THREE.BoxGeometry(0.36, 1.22, lay.L + 0.02), M(s * (AISLE.xOut + 0.1), 0.61, zc));
      }
    });

    // outer aisle wall cornice + string course
    const zLen = lay.z0 - lay.z1, zMid = (lay.z0 + lay.z1) / 2;
    for (const s of [-1, 1]) {
      ctx.add('trim', new THREE.BoxGeometry(0.56, 0.32, zLen + 0.04), M(s * (AISLE.xOut + 0.08), AISLE.top + 0.08, zMid));
      ctx.add('trim', new THREE.BoxGeometry(0.24, 0.16, zLen + 0.02), M(s * (AISLE.xOut + 0.05), 12.85, zMid));
    }

    // aisle lean-to roofs
    const rA = seg.aisleRoof.zA, rB = seg.aisleRoof.zB;
    const rLen = Math.abs(rA - rB), rMid = (rA + rB) / 2;
    const ix = 7.92, iy = 20.96, ox = 14.36, oy = 13.94;
    const dxx = ox - ix, dyy = iy - oy;
    const slope = Math.hypot(dxx, dyy), angA = Math.atan2(dyy, dxx);
    for (const s of [-1, 1]) {
      const mx = s * (ix + ox) / 2, my = (iy + oy) / 2;
      ctx.add('roof', new THREE.BoxGeometry(slope + 0.12, 0.22, rLen + 0.03), M(mx, my, rMid, 0, 0, -s * angA));
      ctx.add('copper', new THREE.BoxGeometry(0.22, 0.17, rLen + 0.05), M(s * (ox - 0.02), oy - 0.03, rMid));
    }
  }

  // west block roof, nave roof, choir roof
  addGableRoofPiece(ctx, { cx: 0, cz: 35.85, length: 8.9, halfSpan: ROOF.halfSpan, eaveY: ROOF.eaveY, ridgeY: ROOF.ridgeY });
  addGableRoofPiece(ctx, { cx: 0, cz: 13.8, length: 35.2, halfSpan: ROOF.halfSpan, eaveY: ROOF.eaveY, ridgeY: ROOF.ridgeY });
  addGableRoofPiece(ctx, { cx: 0, cz: -25.2, length: 17.8, halfSpan: ROOF.halfSpan, eaveY: ROOF.eaveY, ridgeY: ROOF.ridgeY });
  // ridge cresting
  addCresting(ctx, 0, 39.95, 0, -3.85, ROOF.ridgeY + 0.2, { step: 0.95, h: 0.52 });
  addCresting(ctx, 0, -16.45, 0, -34.0, ROOF.ridgeY + 0.2, { step: 0.95, h: 0.52 });

  // flying buttresses: nave boundaries
  const addSideSupports = (bounds, variantStart) => {
    let v = variantStart;
    for (const zb of bounds) {
      for (const s of [-1, 1]) {
        const wallX = s * HIGH_WALL.xOut;
        const px = s * PIER.x, pz = zb;
        addButtressPier(ctx, px, pz, s, 0, v);
        addFlyer(ctx, wallX, zb, s > 0 ? 0 : Math.PI, PIER.x - HIGH_WALL.xOut, 27.65, 21.4);
        v++;
      }
    }
    return v;
  };
  pierVariant = addSideSupports(N.bounds, pierVariant);
  pierVariant = addSideSupports(C.bounds.slice(0, 3), pierVariant);
  ctx._pierVariant = pierVariant;
}

/* ================================================================== */
/*  Transept exterior                                                  */
/* ================================================================== */

function buildTranseptExterior(ctx) {
  const { TRANSEPT: TR, ROOF } = DIM;
  const zc = TR.zc, endX = TR.endX, wallH = TR.wallH;

  /* ---- end facades (north & south) ---- */
  for (const sx of [-1, 1]) {
    const faceX = sx * endX, faceZ = zc;
    const yaw = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    const base = M(faceX, 0, faceZ, 0, yaw, 0);
    const addL = (bucket, geo, local) => ctx.add(bucket, geo, mul(base, local));

    // wall panel with rose hole
    addFacePanel(ctx, 'ashlar', {
      faceX, faceY0: 0, faceZ, yaw, width: 12.6, height: wallH, thickness: 0.9,
      holes: [circleHole(0, 21.8, 4.3)], curveSegments: 40,
    });
    addRose(ctx, faceX, 21.8, faceZ, yaw, 4.3, { bucket: 'roseMain', recess: 0.46, glowRing: 1 });

    // portal
    addPortal(ctx, faceX, faceZ, yaw, {
      w0: 3.8, h0: 6.8, layers: 3, b: 0.5, stepZ: 0.16, z0: 0.24,
      trumeauVariant: 'saint', trumeauScale: 2.2, figureVariant: 'king', angelVariant: 'angel',
    });

    // blind arcade with statuettes above portal
    const ay = 10.1, ah = 5.5, aw = 10.6, count = 5, stepA = aw / count;
    addL('dark', new THREE.BoxGeometry(aw, ah, 0.05), M(0, ay + ah / 2, 0.035));
    addL('ashlar', arcadeScreenGeo(aw, ah, 0.36, count, 1.2, 0.70, 3.6, 10), M(0, ay, 0.05));
    addL('trim', new THREE.BoxGeometry(aw + 0.3, 0.22, 0.58), M(0, ay - 0.05, 0.22));
    addL('trim', new THREE.BoxGeometry(aw + 0.36, 0.26, 0.64), M(0, ay + ah + 0.07, 0.24));
    for (let i = 0; i <= count; i++) {
      const lx = -aw / 2 + stepA * i;
      addL('trim', cylGeo(0.075, 0.085, 3.35, 8), M(lx, ay + 2.42, 0.42));
      addL('trim', new THREE.BoxGeometry(0.2, 0.14, 0.2), M(lx, ay + 0.75, 0.42));
      addL('trim', new THREE.BoxGeometry(0.18, 0.12, 0.2), M(lx, ay + 4.05, 0.42));
    }
    const variants = ['king', 'bishop', 'saint', 'angel', 'king'];
    for (let i = 0; i < count; i++) {
      const lx = -aw / 2 + stepA * (i + 0.5);
      const wp = new THREE.Vector3(lx, ay + 0.76, 0.47).applyMatrix4(base);
      addStatue(ctx, wp.x, wp.y, wp.z, yaw, 2.12, variants[(i + (sx > 0 ? 0 : 2)) % variants.length]);
    }

    // gable wall
    const gbBase = wallH, gbH = 8.6, gbW = 12.2;
    const gb = gableGeo(gbW, gbH, 0.5, { cx: 0, cy: 4.35, r: 1.05 }, 30);
    addL('ashlar', gb, M(0, gbBase, 0.06));
    const roseW = new THREE.Vector3(0, gbBase + 4.35, 0.56).applyMatrix4(base);
    addRose(ctx, roseW.x, roseW.y, roseW.z, yaw, 1.05, { bucket: 'roseSmall', recess: 0.3 });
    // gable cornice base
    addL('trim', new THREE.BoxGeometry(gbW + 0.4, 0.36, 1.06), M(0, gbBase + 0.06, 0.22));
    // coping & crockets
    const slopeLen = Math.hypot(gbW / 2, gbH), sAng = Math.atan2(gbH, gbW / 2);
    for (const s of [-1, 1]) {
      addL('trim', new THREE.BoxGeometry(slopeLen + 0.2, 0.32, 0.72), M(s * gbW / 4, gbBase + gbH / 2 + 0.15, 0.52, 0, 0, -s * sAng));
      for (let k = 1; k <= 8; k++) {
        const t = k / 9.3;
        const lx = s * (gbW / 2) * (1 - t), ly = gbBase + gbH * t + 0.27;
        addL('trim', coneGeo(0.14, 0.46, 4, 0, 0.21, 0), M(lx, ly, 0.82, -0.75, 0, s * 0.45));
      }
    }
    // apex cross
    const apexW = new THREE.Vector3(0, gbBase + gbH - 0.02, 0.55).applyMatrix4(base);
    addCross(ctx, apexW.x, apexW.y, apexW.z, 0.88, 'gold');
    // corner pinnacles
    for (const s of [-1, 1]) {
      const pw = new THREE.Vector3(s * 5.85, 0, 0.25).applyMatrix4(base);
      addPinnacle(ctx, pw.x, gbBase - 0.05, pw.z, 1.12, 6.35, 0);
    }
  }

  /* ---- arm side walls (facing ±Z) ---- */
  for (const sx of [-1, 1]) {
    const centerX = sx * (7.9 + 9.15);
    for (const dir of [-1, 1]) {
      const faceZ = dir > 0 ? -3.8 : -16.4;   // -3.8 faces +Z (west), -16.4 faces -Z (east)
      const yaw = dir > 0 ? 0 : Math.PI;
      const base = M(centerX, 0, faceZ, 0, yaw, 0);
      const baysX = [-6.1, 0, 6.1];
      const holes = [];
      for (const bx of baysX) {
        holes.push(pointedHole(2.7, 5.6, 13.8, bx));
        holes.push(pointedHole(3.35, 22.9, 31.9, bx));
      }
      addFacePanel(ctx, 'ashlar', {
        faceX: centerX, faceY0: 0, faceZ, yaw, width: 18.3, height: wallH, thickness: 0.9,
        holes, curveSegments: 12,
      });
      baysX.forEach((bx, bi) => {
        const wx = centerX + Math.cos(yaw) * bx, wz = faceZ - Math.sin(yaw) * bx;
        addWindow(ctx, wx, 5.6, wz, yaw, {
          w: 2.7, h: 8.2, type: 'two', glassBucket: GLASS_SEQ[(bi + (sx > 0 ? 0 : 1)) % 3],
          border: 0.3, recess: 0.42, transom: 2.0,
        });
        addWindow(ctx, wx, 22.9, wz, yaw, {
          w: 3.35, h: 9.0, type: 'four', glassBucket: GLASS_SEQ[(bi + 1 + (dir > 0 ? 0 : 1)) % 3],
          border: 0.34, recess: 0.42, transom: 2.1,
        });
      });
      // engaged pilaster buttresses
      for (const lx of [-9.1, -3.05, 3.05, 9.1]) {
        ctx.add('ashlar', new THREE.BoxGeometry(0.95, 32.6, 1.08), mul(base, M(lx, 16.3, 0.32)));
        ctx.add('ashlar', new THREE.BoxGeometry(1.2, 2.0, 1.34), mul(base, M(lx, 1.0, 0.38)));
        ctx.add('trim', new THREE.BoxGeometry(1.12, 0.28, 1.22), mul(base, M(lx, 14.12, 0.34)));
        ctx.add('trim', new THREE.BoxGeometry(1.12, 0.28, 1.22), mul(base, M(lx, 21.32, 0.34)));
        ctx.add('trim', new THREE.BoxGeometry(1.24, 0.4, 1.36), mul(base, M(lx, 33.05, 0.36)));
      }
    }
  }

  /* ---- transept roof & cresting ---- */
  addGableRoofPiece(ctx, { cx: 0, cz: zc, length: 54.9, halfSpan: 6.65, eaveY: ROOF.eaveY, ridgeY: ROOF.ridgeY, yaw: Math.PI / 2 });
  addCresting(ctx, -27.2, zc, 27.2, zc, ROOF.ridgeY + 0.2, { step: 0.95, h: 0.52, skip: (x) => Math.abs(x) < 8.2 });

  /* ---- corner piers ---- */
  for (const sx of [-1, 1]) for (const szDir of [-1, 1]) {
    const px = sx * endX, pz = szDir > 0 ? -3.8 : -16.4;
    const zcSign = szDir > 0 ? 1 : -1;
    ctx.add('ashlar', new THREE.BoxGeometry(2.15, 2.0, 2.15), M(px, 1.0, pz));
    ctx.add('trim', new THREE.BoxGeometry(2.3, 0.28, 2.3), M(px, 2.08, pz));
    ctx.add('ashlar', new THREE.BoxGeometry(1.84, 19.9, 1.84), M(px, 12.1, pz));
    ctx.add('trim', new THREE.BoxGeometry(2.06, 0.32, 2.06), M(px, 22.12, pz));
    ctx.add('ashlar', new THREE.BoxGeometry(1.52, 11.5, 1.52), M(px, 27.95, pz));
    ctx.add('trim', new THREE.BoxGeometry(1.82, 0.34, 1.82), M(px, 33.62, pz));
    addPinnacle(ctx, px, 33.72, pz, 1.2, 6.5, 0);
    const nx = sx, nz = zcSign;
    const gx = px + nx * 0.42, gz = pz + nz * 0.42;
    addGargoyle(ctx, gx, 33.0, gz, Math.atan2(nx, nz), 0.95);
  }
}

/* ================================================================== */
/*  Apse / chevet exterior                                             */
/* ================================================================== */

function apseFrame(theta) {
  const nx = Math.cos(theta), nz = -Math.sin(theta);
  const yaw = Math.atan2(nx, nz);
  return { nx, nz, yaw, f: M(0, 0, DIM.APSE.zc, 0, yaw, 0) };
}

function buildApseExterior(ctx) {
  const A = DIM.APSE, zc = A.zc;
  let pierVariant = ctx._pierVariant || 0;

  /* ---- high apse wall segments ---- */
  for (let m = 0; m < 7; m++) {
    const th = (m + 0.5) * Math.PI / 7;
    const { nx, nz, yaw, f } = apseFrame(th);
    const fx = A.highOut * nx, fz = zc + A.highOut * nz;
    addFacePanel(ctx, 'ashlar', {
      faceX: fx, faceY0: 20.9, faceZ: fz, yaw, width: 4.04, height: 13.0, thickness: A.highThick,
      holes: [pointedHole(2.1, 1.9, 10.4, 0)], curveSegments: 12,
    });
    addWindow(ctx, fx, 22.8, fz, yaw, {
      w: 2.1, h: 8.5, type: 'two', glassBucket: GLASS_SEQ[(m + 1) % 3],
      border: 0.3, recess: 0.42, transom: 2.0,
    });
    // lower strip
    ctx.add('ashlar', new THREE.BoxGeometry(4.06, 1.45, A.highThick), mul(f, M(0, 20.175, 8.5)));
  }

  /* ---- high apse roof (half cone) ---- */
  {
    const N = 32, r = 9.1, yB = 33.45, apex = new THREE.Vector3(0, 44.05, zc);
    const pos = [];
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI, t1 = ((i + 1) / N) * Math.PI;
      const b0 = [r * Math.cos(t0), yB, zc - r * Math.sin(t0)];
      const b1 = [r * Math.cos(t1), yB, zc - r * Math.sin(t1)];
      pos.push(apex.x, apex.y, apex.z, ...b0, ...b1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    ctx.add('roof', g);
    // hip ribs
    for (let j = 0; j <= 7; j++) {
      const th = j * Math.PI / 7;
      const p0 = new THREE.Vector3(r * Math.cos(th), yB, zc - r * Math.sin(th));
      addRod(ctx, 'copper', p0, apex.clone(), 0.11, 6);
    }
  }

  /* ---- ambulatory outer wall ---- */
  for (let m = 0; m < 7; m++) {
    const th = (m + 0.5) * Math.PI / 7;
    const { nx, nz, yaw, f } = apseFrame(th);
    const fx = A.ambOut * nx, fz = zc + A.ambOut * nz;
    addFacePanel(ctx, 'ashlar', {
      faceX: fx, faceY0: 0, faceZ: fz, yaw, width: 6.18, height: 13.96, thickness: A.ambThick,
      holes: [pointedHole(2.5, 3.2, 10.4, 0)], curveSegments: 12,
    });
    addWindow(ctx, fx, 3.2, fz, yaw, {
      w: 2.5, h: 7.2, type: 'two', glassBucket: GLASS_SEQ[(m + 2) % 3],
      border: 0.29, recess: 0.42, transom: 1.95,
    });
    ctx.add('ashlar', new THREE.BoxGeometry(6.2, 1.22, 0.34), mul(f, M(0, 0.61, 14.22)));
    ctx.add('trim', new THREE.BoxGeometry(6.2, 0.3, 0.56), mul(f, M(0, 13.88, 14.25)));
  }

  /* ---- ambulatory lean-to roof ring ---- */
  {
    const N = 36, r0 = 8.95, y0 = 20.94, r1 = 14.36, y1 = 13.94;
    const pos = [];
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI, t1 = ((i + 1) / N) * Math.PI;
      const in0 = [r0 * Math.cos(t0), y0, zc - r0 * Math.sin(t0)];
      const in1 = [r0 * Math.cos(t1), y0, zc - r0 * Math.sin(t1)];
      const out0 = [r1 * Math.cos(t0), y1, zc - r1 * Math.sin(t0)];
      const out1 = [r1 * Math.cos(t1), y1, zc - r1 * Math.sin(t1)];
      pos.push(...in0, ...out0, ...in1, ...out0, ...out1, ...in1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    ctx.add('roof', g);
    // eave roll
    const pts = [];
    for (let i = 0; i <= 36; i++) { const t = (i / 36) * Math.PI; pts.push(new THREE.Vector3(14.32 * Math.cos(t), y1 - 0.02, zc - 14.32 * Math.sin(t))); }
    ctx.add('copper', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.12, 6, false));
    const pts2 = [];
    for (let i = 0; i <= 30; i++) { const t = (i / 30) * Math.PI; pts2.push(new THREE.Vector3(8.98 * Math.cos(t), y0 + 0.04, zc - 8.98 * Math.sin(t))); }
    ctx.add('copper', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 40, 0.09, 6, false));
  }

  /* ---- high-wall pilasters & gargoyles at joints ---- */
  for (let j = 1; j <= 6; j++) {
    const th = j * Math.PI / 7;
    const { nx, nz, yaw, f } = apseFrame(th);
    ctx.add('ashlar', new THREE.BoxGeometry(0.72, 12.4, 0.5), mul(f, M(0, 27.05, 8.95)));
    ctx.add('trim', new THREE.BoxGeometry(0.86, 0.25, 0.62), mul(f, M(0, 33.15, 8.98)));
    ctx.add('trim', new THREE.BoxGeometry(0.86, 0.25, 0.62), mul(f, M(0, 21.0, 8.98)));
    addGargoyle(ctx, nx * 8.95, 32.85, zc + nz * 8.95, yaw, 0.95);
  }

  /* ---- radiating supports for the apse ---- */
  for (let j = 1; j <= 6; j++) {
    const th = j * Math.PI / 7;
    const nx = Math.cos(th), nz = -Math.sin(th);
    const px = A.pierR * nx, pz = zc + A.pierR * nz;
    addButtressPier(ctx, px, pz, nx, nz, pierVariant++);
    // flyer frame: local +X = radial outward
    const yawF = Math.atan2(-nz, nx); // = th
    addFlyer(ctx, A.highOut * nx, zc + A.highOut * nz, yawF, A.pierR - A.highOut, 27.65, 21.4);
  }
  ctx._pierVariant = pierVariant;

  /* ---- fleche of the chevet ---- */
  ctx.add('roof', drumGeo(1.32, 1.55, 5.8, 8, Math.PI / 8), M(0, 39.3, -37.6));
  addSpire(ctx, {
    x: 0, y: 44.5, z: -37.6, radius: 1.4, height: 12.9, sides: 8,
    crocketStart: 0.10, crocketEnd: 0.93, crocketStep: 1.18, crocketSize: 0.21,
    ribs: true, ribBucket: 'copper', ribRadius: 0.055, crocketBucket: 'roof', cap: true,
  });
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2;
    addLucarne(ctx, M(Math.sin(a) * 0.72, 45.0, -37.6 + Math.cos(a) * 0.72, 0, a, 0), 0.74, 1.12, 0.85, 0.56);
  }
  addCross(ctx, 0, 57.4, -37.6, 0.58, 'gold', { rooster: false });
}

/* ================================================================== */
/*  Central fleche (crossing)                                          */
/* ================================================================== */

function buildCentralFleche(ctx) {
  const cx = 0, cz = DIM.CROSSING.zc;
  // stepped octagonal bases
  ctx.add('ashlar', drumGeo(5.82, 6.12, 1.25, 8, Math.PI / 8), M(cx, 39.45, cz));
  ctx.add('ashlar', drumGeo(5.26, 5.56, 5.25, 8, Math.PI / 8), M(cx, 40.3, cz));
  ctx.add('trim', drumGeo(5.56, 5.56, 0.38, 8, Math.PI / 8), M(cx, 45.35, cz));
  ctx.add('trim', drumGeo(5.98, 5.98, 0.28, 8, Math.PI / 8), M(cx, 40.35, cz));
  // belt of blind arcade on cardinal faces of drum
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    const nx = Math.sin(a), nz = Math.cos(a);
    const ap = 5.2 * Math.cos(Math.PI / 8);
    // small dark lancet
    const lx = cx + nx * (ap + 0.015), lz = cz + nz * (ap + 0.015);
    ctx.add('dark', pointedGlassGeo(0.9, 2.0), M(lx, 41.6, lz, 0, a, 0));
    ctx.add('trim', archRingGeo(0.9, 2.0, 0.14, 0.18, 8), M(lx, 41.6, lz, 0, a, 0));
  }
  // 8 lucarnes + 8 pinnacles + 8 gargoyles
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    addLucarne(ctx, M(cx + Math.sin(a) * 3.5, 45.55, cz + Math.cos(a) * 3.5, 0, a, 0), 1.55, 2.5, 1.95, 1.3);
    const a2 = a + Math.PI / 8;
    addPinnacle(ctx, cx + Math.sin(a2) * 5.42, 45.5, cz + Math.cos(a2) * 5.42, 0.8, 4.95, a2);
    addGargoyle(ctx, cx + Math.sin(a2) * 5.2, 45.15, cz + Math.cos(a2) * 5.2, a2, 0.88);
  }
  // spire
  const yS = 45.6, H = 34.0;
  addSpire(ctx, {
    x: cx, y: yS, z: cz, radius: 4.0, height: H, sides: 8,
    crocketStart: 0.06, crocketEnd: 0.955, crocketStep: 1.42, crocketSize: 0.4,
    ribs: true, ribBucket: 'copper', ribRadius: 0.1, crocketBucket: 'roof',
  });
  // mid-spire collar band
  const yC = yS + H * 0.36;
  const rC = 4.0 * (1 - 0.36);
  ctx.add('copper', drumGeo(rC + 0.04, rC + 0.1, 0.26, 8, Math.PI / 8), M(cx, yC, cz));
  // apex finial
  addCross(ctx, cx, yS + H, cz, 1.1, 'gold', { rooster: true });
}

export { buildNaveChoirExterior, buildTranseptExterior, buildApseExterior, buildCentralFleche, addFacePanel, faceBox, facePoint, addGableRoofPiece, addCresting, addButtressPier, addFlyer, apseFrame };

/* ================================================================== */
/*  Interior                                                           */
/* ================================================================== */

function addInteriorPier(ctx, x, z) {
  const add = (bucket, geo, local) => ctx.add(bucket, geo, mul(M(x, 0, z), local));
  add('trim', new THREE.BoxGeometry(1.3, 0.5, 1.3), M(0, 0.25, 0));
  add('trim', new THREE.CylinderGeometry(0.64, 0.74, 0.2, 12), M(0, 0.6, 0));
  add('trim', new THREE.TorusGeometry(0.62, 0.075, 6, 18), M(0, 0.74, 0, Math.PI / 2, 0, 0));
  add('trim', new THREE.CylinderGeometry(0.45, 0.49, 6.1, 14), M(0, 0.78 + 3.05, 0));
  // four engaged shafts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add('trim', new THREE.CylinderGeometry(0.13, 0.155, 6.1, 8), M(sx * 0.4, 0.78 + 3.05, sz * 0.38));
    add('trim', new THREE.BoxGeometry(0.31, 0.17, 0.31), M(sx * 0.4, 0.72, sz * 0.38));
    add('trim', new THREE.BoxGeometry(0.33, 0.18, 0.33), M(sx * 0.4, 6.93, sz * 0.38));
  }
  // capital
  add('trim', new THREE.CylinderGeometry(0.76, 0.46, 0.55, 12), M(0, 6.9 + 0.275, 0));
  add('trim', new THREE.BoxGeometry(1.4, 0.22, 1.4), M(0, 7.56, 0));
  add('trim', new THREE.BoxGeometry(1.52, 0.12, 1.52), M(0, 7.72, 0));
}

function addVaultShaft(ctx, x, z) {
  const side = x >= 0 ? 1 : -1;
  ctx.add('trim', new THREE.BoxGeometry(0.72, 0.26, 0.62), M(x, 19.57, z));
  ctx.add('trim', new THREE.CylinderGeometry(0.1, 0.115, 1.78, 8), M(x, 20.43, z));
  for (const sz of [-1, 1]) {
    ctx.add('trim', new THREE.CylinderGeometry(0.082, 0.095, 1.62, 7), M(x + side * 0.02, 20.36, z + sz * 0.19));
  }
  ctx.add('trim', new THREE.BoxGeometry(0.68, 0.26, 0.66), M(x, 21.36, z));
}

function addChandelier(ctx, x, y, z, R, { candles = 12, ceilY = 33.0, chain = true } = {}) {
  // main ring (horizontal)
  ctx.add('gold', new THREE.TorusGeometry(R, 0.065, 6, 40), M(x, y, z, Math.PI / 2, 0, 0));
  ctx.add('gold', new THREE.TorusGeometry(R * 0.88, 0.04, 5, 36), M(x, y - 0.11, z, Math.PI / 2, 0, 0));
  // hub rings
  ctx.add('gold', new THREE.TorusGeometry(R * 0.3, 0.045, 5, 20), M(x, y + 0.95, z, Math.PI / 2, 0, 0));
  ctx.add('gold', new THREE.SphereGeometry(0.16, 10, 8), M(x, y + 1.2, z));
  // spokes
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    const c = Math.cos(a), s = Math.sin(a);
    addRod(ctx, 'iron', new THREE.Vector3(x + c * R * 0.3, y + 0.95, z + s * R * 0.3), new THREE.Vector3(x + c * R, y + 0.02, z + s * R), 0.022, 5);
    addRod(ctx, 'iron', new THREE.Vector3(x + c * R * 0.1, y + 1.15, z + s * R * 0.1), new THREE.Vector3(x + c * R * 0.3, y + 0.95, z + s * R * 0.3), 0.02, 5);
  }
  // chain to vault
  if (chain) {
    addRod(ctx, 'iron', new THREE.Vector3(x, y + 1.2, z), new THREE.Vector3(x, ceilY - 0.05, z), 0.03, 6);
    for (let k = 0; k < 6; k++) {
      ctx.add('gold', new THREE.TorusGeometry(0.11, 0.026, 5, 10), M(x, y + 2.0 + k * 1.2, z, 0, k % 2 ? Math.PI / 2 : 0, 0));
    }
  }
  // candles
  for (let k = 0; k < candles; k++) {
    const a = (k / candles) * Math.PI * 2;
    const cx = x + Math.cos(a) * R, cz = z + Math.sin(a) * R;
    ctx.add('gold', new THREE.CylinderGeometry(0.085, 0.045, 0.11, 8), M(cx, y + 0.11, cz));
    ctx.add('cloth', new THREE.CylinderGeometry(0.032, 0.036, 0.34, 6), M(cx, y + 0.34, cz));
    const fl = new THREE.SphereGeometry(0.055, 7, 6);
    ctx.add('flame', fl, M(cx, y + 0.57, cz, 0, 0, 0, 1, 1.9, 1));
  }
  ctx.lightPoints.push({ x, y: y + 0.4, z, r: R, kind: 'chandelier' });
}

function addAltarCandle(ctx, x, y, z, h = 0.4) {
  // gold stick
  ctx.add('gold', new THREE.CylinderGeometry(0.055, 0.045, 0.09, 8), M(x, y + 0.045, z));
  ctx.add('gold', new THREE.CylinderGeometry(0.03, 0.055, 0.14, 8), M(x, y + 0.14, z));
  ctx.add('gold', new THREE.CylinderGeometry(0.024, 0.024, 0.52, 7), M(x, y + 0.43, z));
  ctx.add('gold', new THREE.CylinderGeometry(0.07, 0.04, 0.06, 8), M(x, y + 0.7, z));
  ctx.add('cloth', new THREE.CylinderGeometry(0.028, 0.032, h, 6), M(x, y + 0.73 + h / 2, z));
  ctx.add('flame', new THREE.SphereGeometry(0.045, 7, 6), M(x, y + 0.73 + h + 0.06, z, 0, 0, 0, 1, 2.0, 1));
}

function buildInterior(ctx) {
  const { VAULT, HIGH_WALL, APSE } = DIM;
  const N = bayLayout(DIM.NAVE.z0, DIM.NAVE.z1, DIM.NAVE.bays);
  const C = bayLayout(DIM.CHOIR.z0, DIM.CHOIR.z1, DIM.CHOIR.bays);
  const zcA = APSE.zc;

  /* ---------- floor & podium ---------- */
  ctx.add('paving', new THREE.BoxGeometry(54, 0.12, 89), M(0, -0.02, -2.5)); // stone apron slab, top at 0.04
  // checker floor clipped to the interior plan (nave + aisles + transept + apse)
  {
    const sh = new THREE.Shape();
    const S = (z) => -z;
    sh.moveTo(-13.2, S(39.2)); sh.lineTo(13.2, S(39.2)); sh.lineTo(13.2, S(-4.3));
    sh.lineTo(25.4, S(-4.3)); sh.lineTo(25.4, S(-15.9)); sh.lineTo(13.2, S(-15.9));
    sh.lineTo(13.2, 34);
    sh.absarc(0, 34, 13.2, 0, Math.PI, true);
    sh.lineTo(-13.2, S(-15.9)); sh.lineTo(-25.4, S(-15.9)); sh.lineTo(-25.4, S(-4.3));
    sh.lineTo(-13.2, S(-4.3)); sh.lineTo(-13.2, S(39.2));
    const fg = new THREE.ShapeGeometry(sh, 28);
    ctx.add('floor', fg, M(0, 0.05, 0, -Math.PI / 2, 0, 0));
  }
  // two-tier podium (plaza at -0.34)
  ctx.add('paving', new THREE.BoxGeometry(60, 0.26, 94), M(0, -0.11, -2.5));
  ctx.add('paving', new THREE.BoxGeometry(62.4, 0.2, 96.4), M(0, -0.24, -2.5));
  // west front steps
  for (let i = 0; i < 3; i++) {
    ctx.add('paving', new THREE.BoxGeometry(20 - i * 0.6, 0.11, 1.0), M(0, -0.055 - i * 0.1, 44.55 + i * 0.95));
  }
  // transept side steps
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.add('paving', new THREE.BoxGeometry(1.0, 0.11, 13 - i * 0.5), M(s * (30.45 + i * 0.95), -0.055 - i * 0.1, -10.1));
    }
  }

  /* ---------- ground arcade, triforium, strips ---------- */
  const segments = [{ lay: N, tag: 'nave' }, { lay: C, tag: 'choir' }];
  for (const seg of segments) {
    const { lay } = seg;
    lay.centers.forEach((zc, bi) => {
      for (const s of [-1, 1]) {
        const yaw = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        // ground arcade wall with tall pointed opening
        const holeW = lay.L - 1.58;
        addFacePanel(ctx, 'ashlar', {
          faceX: s * 7.95, faceY0: 0, faceZ: zc, yaw, width: lay.L + 0.02, height: 13.75, thickness: 0.8,
          holes: [pointedHole(holeW, 0.16, 11.5, 0)], curveSegments: 12,
        });
        // triforium band (4 pointed openings)
        const sp = lay.L / 4.15;
        const triHoles = [];
        for (const k of [-1.5, -0.5, 0.5, 1.5]) triHoles.push(pointedHole(0.68, 0.55, 4.6, k * sp));
        addFacePanel(ctx, 'ashlar', {
          faceX: s * 7.78, faceY0: 13.75, faceZ: zc, yaw, width: lay.L + 0.01, height: 5.72, thickness: 0.46,
          holes: triHoles, curveSegments: 8,
        });
        // dark gallery behind
        ctx.add('dark', new THREE.BoxGeometry(0.18, 5.3, lay.L - 0.06), M(s * 8.16, 16.55, zc));
        // strip above triforium
        ctx.add('ashlar', new THREE.BoxGeometry(0.8, 1.43, lay.L + 0.02), M(s * 7.5, 20.185, zc));
        // string courses
        ctx.add('trim', new THREE.BoxGeometry(0.5, 0.22, lay.L + 0.05), M(s * 7.14, 13.72, zc));
        ctx.add('trim', new THREE.BoxGeometry(0.48, 0.24, lay.L + 0.05), M(s * 7.15, 19.47, zc));
        // triforium colonnettes
        for (const lx of [-sp, 0, sp]) {
          const wz = zc - Math.sin(yaw) * lx;
          ctx.add('trim', new THREE.CylinderGeometry(0.065, 0.075, 3.95, 7), M(s * 7.25, 16.02, wz));
          ctx.add('trim', new THREE.BoxGeometry(0.2, 0.12, 0.2), M(s * 7.25, 14.04, wz));
          ctx.add('trim', new THREE.BoxGeometry(0.2, 0.12, 0.2), M(s * 7.25, 18.02, wz));
        }
      }
    });

    // piers at boundaries + vault shafts
    for (const zb of lay.bounds) {
      for (const s of [-1, 1]) {
        addInteriorPier(ctx, s * 7.05, zb);
        addVaultShaft(ctx, s * 6.98, zb);
      }
    }
  }

  /* ---------- apse interior arcade ---------- */
  for (let m = 0; m < 7; m++) {
    const th = (m + 0.5) * Math.PI / 7;
    const { f } = apseFrame(th);
    // lower arcade panel (radial coordinate = local z)
    ctx.add('ashlar', panelGeo(3.55, 13.75, 0.7, [pointedHole(2.05, 0.16, 11.1, 0)], 12), mul(f, M(0, 0, 7.4)));
    // triforium panel
    ctx.add('ashlar', panelGeo(3.55, 5.72, 0.42, [pointedHole(0.6, 0.6, 4.3, -0.47), pointedHole(0.6, 0.6, 4.3, 0.47)], 8), mul(f, M(0, 13.75, 7.55)));
    ctx.add('dark', new THREE.BoxGeometry(3.5, 5.3, 0.16), mul(f, M(0, 16.55, 8.05)));
    ctx.add('ashlar', new THREE.BoxGeometry(3.68, 1.43, 0.85), mul(f, M(0, 20.185, 8.5)));
    ctx.add('trim', new THREE.BoxGeometry(3.56, 0.22, 0.5), mul(f, M(0, 13.72, 7.35)));
    ctx.add('trim', new THREE.BoxGeometry(3.56, 0.24, 0.48), mul(f, M(0, 19.47, 7.35)));
    ctx.add('trim', new THREE.CylinderGeometry(0.065, 0.075, 3.95, 7), mul(f, M(0, 16.02, 7.28)));
  }
  for (let j = 1; j <= 6; j++) {
    const th = j * Math.PI / 7;
    addInteriorPier(ctx, 7.05 * Math.cos(th), zcA - 7.05 * Math.sin(th));
    addVaultShaft(ctx, 6.98 * Math.cos(th), zcA - 6.98 * Math.sin(th));
  }

  /* ---------- ambulatory ceiling (half ring) + apse half dome ---------- */
  {
    const N2 = 26, r0 = 8.0, r1 = 13.42, y = 13.72;
    const pos = [];
    for (let i = 0; i < N2; i++) {
      const t0 = (i / N2) * Math.PI, t1 = ((i + 1) / N2) * Math.PI;
      const a = [r0 * Math.cos(t0), y, zcA - r0 * Math.sin(t0)];
      const b = [r1 * Math.cos(t0), y, zcA - r1 * Math.sin(t0)];
      const c = [r0 * Math.cos(t1), y, zcA - r0 * Math.sin(t1)];
      const d = [r1 * Math.cos(t1), y, zcA - r1 * Math.sin(t1)];
      pos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos.slice(), 3));
    // force upward normals
    g.computeVertexNormals();
    ctx.add('vault', g);
  }
  addHalfDome(ctx, { cx: 0, cz: zcA, yBase: 30.8, radius: 7.45, height: 3.05, ribs: 7 });

  /* ---------- ribbed vaults: narthex, nave, crossing, transept, choir, aisles ---------- */
  const W = VAULT.span, sp = VAULT.spring, rise = VAULT.rise;
  // narthex (31.2 .. 38.55)
  addVaultBay(ctx, { x: 0, z: (31.2 + 38.55) / 2, width: W, length: 7.35, spring: sp, rise, archStart: true, archEnd: true });
  // nave bays: each contributes its east boundary arch only (31.2 already by narthex)
  N.centers.forEach((zc, i) => {
    addVaultBay(ctx, { x: 0, z: zc, width: W, length: N.L, spring: sp, rise, archStart: true, archEnd: false });
  });
  // crossing (32? crown slightly higher)
  addVaultBay(ctx, { x: 0, z: DIM.CROSSING.zc, width: W, length: 12.6, spring: sp, rise: 12.45, archStart: true, archEnd: false, ribScale: 1.12 });
  // choir bays
  C.centers.forEach((zc) => {
    addVaultBay(ctx, { x: 0, z: zc, width: W, length: C.L, spring: sp, rise, archStart: true, archEnd: false });
  });
  // transept arms
  const armL = (25.3 - 7.05) / 3;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const xc = s * (7.05 + armL * (i + 0.5));
      const archStart = true;
      let archEnd = false;
      if (s > 0 && i === 2) archEnd = true;
      if (s < 0 && i === 0) archEnd = true;
      addVaultBay(ctx, {
        x: xc, z: DIM.CROSSING.zc, yaw: Math.PI / 2, width: 10.8, length: armL,
        spring: sp, rise: 12.45, archStart, archEnd, ribScale: 1.05,
      });
    }
  }
  // aisle vaults
  N.centers.forEach((zc, i) => {
    for (const s of [-1, 1]) {
      addVaultBay(ctx, {
        x: s * 10.5, z: zc, width: 5.8, length: N.L, spring: 10.7, rise: 2.9,
        archStart: true, archEnd: i === 0, ribScale: 0.86,
      });
    }
  });
  C.centers.forEach((zc, i) => {
    for (const s of [-1, 1]) {
      addVaultBay(ctx, {
        x: s * 10.5, z: zc, width: 5.8, length: C.L, spring: 10.7, rise: 2.9,
        archStart: true, archEnd: i === 0, ribScale: 0.86,
      });
    }
  });

  /* ---------- pews ---------- */
  const rows = 15, rowStart = 28.6, rowStep = 1.62;
  for (let r = 0; r < rows; r++) {
    const bz = rowStart - r * rowStep;
    for (const s of [-1, 1]) {
      const cxp = s * 3.5;
      ctx.add('wood', new THREE.BoxGeometry(4.42, 0.12, 0.52), M(cxp, 0.55, bz - 0.31));
      ctx.add('wood', new THREE.BoxGeometry(4.42, 0.84, 0.1), M(cxp, 1.0, bz));
      ctx.add('wood', new THREE.BoxGeometry(4.42, 0.07, 0.13), M(cxp, 1.44, bz + 0.01));
      for (const e of [-1, 1]) {
        ctx.add('wood', new THREE.BoxGeometry(0.12, 1.12, 0.74), M(cxp + e * 2.22, 0.6, bz - 0.28));
      }
      ctx.add('wood', new THREE.BoxGeometry(4.2, 0.1, 0.18), M(cxp, 0.14, bz - 0.88));
    }
  }
  // central carpet runner
  const carLo = -27.4, carHi = 30.6, carLen = carHi - carLo, carMid = (carHi + carLo) / 2;
  ctx.add('carpet', new THREE.BoxGeometry(1.86, 0.03, carLen), M(0, 0.058, carMid));
  for (const s of [-1, 1]) ctx.add('gold', new THREE.BoxGeometry(0.055, 0.035, carLen), M(s * 0.87, 0.06, carMid));

  /* ---------- choir stalls ---------- */
  for (const s of [-1, 1]) {
    const zS = -21.3, len = 7.4;
    ctx.add('wood', new THREE.BoxGeometry(0.95, 0.5, len), M(s * 5.85, 0.29, zS));
    ctx.add('wood', new THREE.BoxGeometry(0.18, 1.45, len), M(s * 6.32, 0.77, zS));
    ctx.add('wood', new THREE.BoxGeometry(1.18, 0.15, len + 0.35), M(s * 5.98, 1.98, zS));
    ctx.add('trim', new THREE.BoxGeometry(0.12, 0.2, len + 0.45), M(s * 5.4, 2.08, zS));
    for (let k = 0; k <= 4; k++) {
      const dz = zS - len / 2 + 0.3 + k * (len - 0.6) / 4;
      ctx.add('wood', new THREE.BoxGeometry(1.02, 1.28, 0.09), M(s * 5.85, 0.7, dz));
    }
  }

  /* ---------- sanctuary steps ---------- */
  ctx.add('floor', new THREE.BoxGeometry(15.0, 0.22, 9.6), M(0, 0.11, -29.9));  // top .22
  ctx.add('floor', new THREE.BoxGeometry(12.0, 0.22, 7.2), M(0, 0.33, -31.0));  // top .44
  ctx.add('floor', new THREE.BoxGeometry(9.0, 0.22, 5.2), M(0, 0.55, -32.2));   // top .66
  ctx.add('carpet', new THREE.BoxGeometry(2.1, 0.03, 5.2), M(0, 0.235, -28.6));
  ctx.add('carpet', new THREE.BoxGeometry(2.1, 0.03, 3.4), M(0, 0.455, -29.3));

  /* ---------- high altar ---------- */
  const zAlt = -30.8, baseY = 0.66;
  ctx.add('trim', new THREE.BoxGeometry(4.6, 1.02, 1.45), M(0, baseY + 0.51, zAlt));
  ctx.add('trim', new THREE.BoxGeometry(4.98, 0.14, 1.74), M(0, baseY + 1.10, zAlt));
  // gilded frontal
  ctx.add('gold', new THREE.BoxGeometry(3.72, 0.64, 0.06), M(0, baseY + 0.52, zAlt + 0.73));
  for (const gx of [-1.22, 0, 1.22]) {
    ctx.add('trim', torusGeo(0.21, 0.045, 5, 16), M(gx, baseY + 0.52, zAlt + 0.775));
    for (const s of [-1, 1]) ctx.add('trim', torusGeo(0.12, 0.032, 5, 12), M(gx + s * 0.2, baseY + 0.52, zAlt + 0.775));
  }
  // linen cloth
  ctx.add('cloth', new THREE.BoxGeometry(5.02, 0.06, 1.78), M(0, baseY + 1.20, zAlt));
  ctx.add('cloth', new THREE.BoxGeometry(2.15, 0.56, 0.035), M(0, baseY + 0.87, zAlt + 0.885));
  ctx.add('gold', new THREE.BoxGeometry(2.19, 0.055, 0.045), M(0, baseY + 0.60, zAlt + 0.885));
  // candlesticks
  const candleX = [-1.95, -1.32, -0.68, 0.68, 1.32, 1.95];
  candleX.forEach((cx, i) => addAltarCandle(ctx, cx, baseY + 1.23, zAlt - 0.15, i % 2 ? 0.34 : 0.44));
  // tall altar cross
  ctx.add('trim', new THREE.CylinderGeometry(0.42, 0.56, 1.18, 8), M(0, baseY + 0.59, -32.15));
  ctx.add('gold', new THREE.TorusGeometry(0.46, 0.06, 5, 18), M(0, baseY + 0.74, -32.15, Math.PI / 2, 0, 0));
  addCross(ctx, 0, baseY + 1.18, -32.15, 1.82, 'gold');
  // two large seven-branch style candelabra flanking the cross
  for (const s of [-1, 1]) {
    ctx.add('gold', new THREE.CylinderGeometry(0.05, 0.13, 2.25, 8), M(s * 2.55, baseY + 1.12, -31.9));
    ctx.add('gold', new THREE.SphereGeometry(0.14, 8, 6), M(s * 2.55, baseY + 1.65, -31.9));
    ctx.add('flame', new THREE.SphereGeometry(0.055, 7, 6), M(s * 2.55, baseY + 2.42, -31.9, 0, 0, 0, 1, 1.9, 1));
  }

  /* ---------- chandeliers ---------- */
  N.centers.forEach((zc) => addChandelier(ctx, 0, 17.55, zc, 1.12, { candles: 12, ceilY: 32.95 }));
  addChandelier(ctx, 0, 19.9, DIM.CROSSING.zc, 1.95, { candles: 18, ceilY: 33.75 });
  addChandelier(ctx, 0, 17.75, C.centers[1], 1.3, { candles: 14, ceilY: 32.95 });
  // extra chandeliers in aisles (smaller)
  // (kept off to preserve point-light budget; geometry-less)

  /* ---------- subtle interior furnishings: holy water stoups at portals ---------- */
  for (const s of [-1, 1]) {
    ctx.add('trim', new THREE.CylinderGeometry(0.28, 0.14, 1.1, 8), M(s * 2.75, 0.59, 35.4));
    ctx.add('trim', new THREE.SphereGeometry(0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(s * 2.75, 1.14, 35.4, Math.PI, 0, 0));
  }
}

/* ================================================================== */
/*  Entry point                                                        */
/* ================================================================== */

export function buildCathedral(ctx) {
  ctx.lightPoints = [];
  ctx._pierVariant = 0;
  buildFacade(ctx);
  buildTowers(ctx);
  buildNaveChoirExterior(ctx);
  buildTranseptExterior(ctx);
  buildApseExterior(ctx);
  buildCentralFleche(ctx);
  buildInterior(ctx);
}
