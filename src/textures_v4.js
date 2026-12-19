import * as THREE from 'three';
import { makeLancetTexture, makeRoseTexture } from './textures.js';

/* ================================================================== */
/*  Opus VIII — high-resolution procedural material set                */
/*  Colour + tangent-space normal + roughness (+ legacy bump)          */
/* ================================================================== */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toTex(canvas, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const rgba = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/** Blur a height canvas a little so the derived normal map is silky rather than stair-stepped. */
function soften(src, px = 1.2) {
  const c = makeCanvas(src.width, src.height);
  const x = c.getContext('2d');
  x.filter = `blur(${px}px)`;
  x.drawImage(src, 0, 0);
  x.filter = 'none';
  return c;
}

/** Convert a grayscale height canvas into an OpenGL-convention tangent-space normal map canvas. */
function heightToNormal(hc, strength = 2.0) {
  const w = hc.width, h = hc.height;
  const src = hc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const dst = img.data;
  const H = (x, y) => src[((((y + h) % h) * w) + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = H(x - 1, y - 1), t = H(x, y - 1), tr = H(x + 1, y - 1);
      const l = H(x - 1, y), r = H(x + 1, y);
      const bl = H(x - 1, y + 1), b = H(x, y + 1), br = H(x + 1, y + 1);
      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength, ny = dy * strength, nz = 1.0;
      const il = 1 / Math.hypot(nx, ny, nz);
      nx *= il; ny *= il; nz *= il;
      const i = (y * w + x) * 4;
      dst[i] = (nx * 0.5 + 0.5) * 255;
      dst[i + 1] = (ny * 0.5 + 0.5) * 255;
      dst[i + 2] = (nz * 0.5 + 0.5) * 255;
      dst[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Derive a roughness map from the colour canvas: darker / recessed areas read rougher. */
function colorToRoughness(cc, base = 232, amp = 26) {
  const w = cc.width, h = cc.height;
  const src = cc.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const dst = img.data;
  for (let i = 0; i < w * h; i++) {
    const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2];
    const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    const v = base + (0.55 - l) * amp * 2;
    dst[i * 4] = dst[i * 4 + 1] = dst[i * 4 + 2] = Math.max(0, Math.min(255, v));
    dst[i * 4 + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  return out;
}

function bricksLayout(seed, S, rows, minW, maxW) {
  const r = rng(seed);
  const rowH = S / rows;
  const blocks = [];
  for (let row = 0; row < rows; row++) {
    let x = -r() * maxW;
    while (x < S) {
      const w = minW + r() * (maxW - minW);
      blocks.push({ x, y: row * rowH, w, h: rowH, row, v: r(), warm: r(), tint: r() });
      x += w;
    }
  }
  return { blocks, rowH };
}

function wrapped(x, w, S, fn) {
  fn(x);
  if (x + w > S) fn(x - S);
  if (x < 0) fn(x + S);
}

/* ================================================================== */
/*  Ashlar limestone — 2048², 4 m tile, 0.5 m courses                  */
/* ================================================================== */

export function makeAshlarV4(aniso) {
  const S = 2048;
  const { blocks, rowH } = bricksLayout(7, S, 8, 380, 720);
  const r = rng(421);
  const c = makeCanvas(S, S), x = c.getContext('2d');
  const h = makeCanvas(S, S), hx = h.getContext('2d');

  // mortar bed
  x.fillStyle = '#5e5648'; x.fillRect(0, 0, S, S);
  hx.fillStyle = '#3c3c3c'; hx.fillRect(0, 0, S, S);

  for (const b of blocks) {
    wrapped(b.x, b.w, S, (bx) => {
      // ---------------- colour ----------------
      const v = (b.v - 0.5) * 40;
      const warm = (b.warm - 0.5) * 16;
      x.fillStyle = rgba(190 + v + warm, 180 + v + warm * 0.35, 160 + v - warm * 0.85);
      x.beginPath(); x.roundRect(bx + 3, b.y + 3, b.w - 6, b.h - 6, 2.5); x.fill();
      // daylight from above: light top, shaded weathering foot
      const gr = x.createLinearGradient(0, b.y, 0, b.y + b.h);
      gr.addColorStop(0, 'rgba(255,250,236,0.24)');
      gr.addColorStop(0.10, 'rgba(255,250,236,0.03)');
      gr.addColorStop(0.82, 'rgba(50,42,30,0.02)');
      gr.addColorStop(1, 'rgba(42,35,24,0.30)');
      x.fillStyle = gr; x.fillRect(bx + 3, b.y + 3, b.w - 6, b.h - 6);
      // mottling & stains
      for (let k = 0; k < 22; k++) {
        const px = bx + r() * b.w, py = b.y + r() * b.h;
        const rad = 6 + r() * 44;
        const g2 = x.createRadialGradient(px, py, 0, px, py, rad);
        const dark = r() > 0.46;
        g2.addColorStop(0, dark ? 'rgba(82,72,54,0.15)' : 'rgba(248,240,220,0.13)');
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g2; x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
      }
      // vertical rain streaks
      for (let k = 0; k < 3; k++) {
        const sx = bx + 8 + r() * (b.w - 16), sw = 2 + r() * 6;
        const sg = x.createLinearGradient(0, b.y, 0, b.y + b.h);
        sg.addColorStop(0, 'rgba(60,52,40,0.11)'); sg.addColorStop(1, 'rgba(60,52,40,0)');
        x.fillStyle = sg; x.fillRect(sx, b.y + 4, sw, b.h * (0.3 + r() * 0.6));
      }
      // pitting & tool marks
      for (let k = 0; k < 46; k++) {
        x.fillStyle = r() > 0.5 ? 'rgba(250,242,224,0.09)' : 'rgba(58,48,36,0.15)';
        x.fillRect(bx + 5 + r() * (b.w - 10), b.y + 5 + r() * (b.h - 10), 1.5 + r() * 3, 1.5 + r() * 3);
      }
      // chipped corner
      if (r() > 0.5) {
        const atL = r() > 0.5, atT = r() > 0.5;
        const cx0 = atL ? bx + 4 : bx + b.w - 4, cy0 = atT ? b.y + 4 : b.y + b.h - 4;
        const cg = x.createRadialGradient(cx0, cy0, 0, cx0, cy0, 22 + r() * 22);
        cg.addColorStop(0, 'rgba(52,44,32,0.42)'); cg.addColorStop(1, 'rgba(52,44,32,0)');
        x.fillStyle = cg; x.fillRect(bx + 3, b.y + 3, b.w - 6, b.h - 6);
      }
      // thin dark joint line hugging the block
      x.strokeStyle = 'rgba(36,30,22,0.42)'; x.lineWidth = 2.2;
      x.beginPath(); x.roundRect(bx + 4, b.y + 4, b.w - 8, b.h - 8, 2); x.stroke();

      // ---------------- height ----------------
      const hv = 148 + (b.v - 0.5) * 34 + (b.tint - 0.5) * 20;
      const hg = hx.createLinearGradient(0, b.y, 0, b.y + b.h);
      hg.addColorStop(0, `rgb(${Math.min(255, hv + 26) | 0},0,0)`);
      hg.addColorStop(0.14, `rgb(${hv | 0},0,0)`);
      hg.addColorStop(0.86, `rgb(${hv - 12 | 0},0,0)`);
      hg.addColorStop(1, `rgb(${hv - 34 | 0},0,0)`);
      // grayscale via filtered canvas? draw directly in gray: use a second fill with rgb values
      hx.fillStyle = `rgb(${Math.min(255, hv + 22) | 0},${Math.min(255, hv + 22) | 0},${Math.min(255, hv + 22) | 0})`;
      hx.beginPath(); hx.roundRect(bx + 5, b.y + 5, b.w - 10, b.h - 10, 4); hx.fill();
      const hgr = hx.createLinearGradient(0, b.y, 0, b.y + b.h);
      hgr.addColorStop(0, 'rgba(255,255,255,0.10)');
      hgr.addColorStop(0.12, 'rgba(255,255,255,0)');
      hgr.addColorStop(0.88, 'rgba(0,0,0,0.06)');
      hgr.addColorStop(1, 'rgba(0,0,0,0.24)');
      hx.fillStyle = hgr; hx.fillRect(bx + 5, b.y + 5, b.w - 10, b.h - 10);
      // raised centre tooling + pitting in height
      for (let k = 0; k < 34; k++) {
        const px = bx + 10 + r() * (b.w - 20), py = b.y + 8 + r() * (b.h - 16);
        const rr = 1.5 + r() * 4;
        hx.fillStyle = r() > 0.55 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.20)';
        hx.beginPath(); hx.arc(px, py, rr, 0, Math.PI * 2); hx.fill();
      }
      // occasional fracture line
      if (r() > 0.72) {
        const fx = bx + b.w * (0.2 + r() * 0.6), fy = b.y + 8;
        hx.strokeStyle = 'rgba(0,0,0,0.42)'; hx.lineWidth = 2 + r() * 1.5;
        hx.beginPath(); hx.moveTo(fx, fy);
        hx.lineTo(fx + (r() - 0.5) * 30, fy + b.h * 0.3);
        hx.lineTo(fx + (r() - 0.5) * 46, fy + b.h * 0.6);
        hx.stroke();
        x.strokeStyle = 'rgba(44,36,26,0.34)'; x.lineWidth = 1.6;
        x.beginPath(); x.moveTo(fx + bx * 0, fy);
        x.lineTo(fx + 8, fy + b.h * 0.32); x.lineTo(fx - 6, fy + b.h * 0.58); x.stroke();
      }
    });
  }

  // global micro-grain overlay on height (fast random specks)
  const id = hx.getImageData(0, 0, S, S), d = id.data;
  const rr = rng(99);
  for (let i = 0; i < S * S; i++) {
    const n = (rr() - 0.5) * 18;
    const v = d[i * 4] + n;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  hx.putImageData(id, 0, 0);

  // subtle colour grain
  const cid = x.getImageData(0, 0, S, S), cd = cid.data;
  for (let i = 0; i < S * S; i++) {
    const n = (rr() - 0.5) * 14;
    cd[i * 4] = Math.max(0, Math.min(255, cd[i * 4] + n));
    cd[i * 4 + 1] = Math.max(0, Math.min(255, cd[i * 4 + 1] + n));
    cd[i * 4 + 2] = Math.max(0, Math.min(255, cd[i * 4 + 2] + n));
  }
  x.putImageData(cid, 0, 0);

  const hs = soften(h, 1.1);
  const normal = heightToNormal(hs, 2.2);
  const rough = colorToRoughness(c, 236, 22);
  return {
    map: toTex(c, { aniso }),
    normalMap: toTex(normal, { srgb: false, aniso }),
    roughnessMap: toTex(rough, { srgb: false, aniso }),
    bump: toTex(hs, { srgb: false, aniso }),
    size: S,
  };
}

/* ================================================================== */
/*  Carved limestone (trim / mouldings) — 1024², fine grain            */
/* ================================================================== */

export function makeTrimV4(aniso) {
  const S = 1024;
  const r = rng(777);
  const c = makeCanvas(S, S), x = c.getContext('2d');
  const h = makeCanvas(S, S), hx = h.getContext('2d');
  x.fillStyle = '#e7dcc8'; x.fillRect(0, 0, S, S);
  hx.fillStyle = '#8c8c8c'; hx.fillRect(0, 0, S, S);
  // broad warm/cool mottling
  for (let i = 0; i < 130; i++) {
    const px = r() * S, py = r() * S, rad = 30 + r() * 160;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const dark = r() > 0.5;
    g.addColorStop(0, dark ? 'rgba(120,104,80,0.10)' : 'rgba(255,248,232,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    const gh = hx.createRadialGradient(px, py, 0, px, py, rad);
    gh.addColorStop(0, dark ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)');
    gh.addColorStop(1, 'rgba(0,0,0,0)');
    hx.fillStyle = gh; hx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  // veins
  for (let k = 0; k < 22; k++) {
    let px = r() * S, py = r() * S;
    const steps = 8 + (r() * 10 | 0);
    x.strokeStyle = 'rgba(96,84,64,0.16)'; x.lineWidth = 1 + r() * 1.4;
    hx.strokeStyle = 'rgba(0,0,0,0.16)'; hx.lineWidth = 1 + r() * 1.6;
    x.beginPath(); hx.beginPath();
    x.moveTo(px, py); hx.moveTo(px, py);
    for (let s = 0; s < steps; s++) {
      px += (r() - 0.5) * 90; py += (r() - 0.3) * 40;
      x.lineTo(px, py); hx.lineTo(px, py);
    }
    x.stroke(); hx.stroke();
  }
  // chisels / pitting
  const id = hx.getImageData(0, 0, S, S), d = id.data;
  for (let i = 0; i < S * S; i++) {
    const n = (r() - 0.5) * 26;
    const v = d[i * 4] + n;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  hx.putImageData(id, 0, 0);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = r() > 0.5 ? 'rgba(250,244,230,0.10)' : 'rgba(70,58,42,0.12)';
    x.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
  }
  const hs = soften(h, 0.8);
  return {
    map: toTex(c, { aniso }),
    normalMap: toTex(heightToNormal(hs, 1.35), { srgb: false, aniso }),
    roughnessMap: toTex(colorToRoughness(c, 240, 14), { srgb: false, aniso }),
    bump: toTex(hs, { srgb: false, aniso }),
    size: S,
  };
}

/* ================================================================== */
/*  Slate roof — 1024², fish-scale / coursed slates                    */
/* ================================================================== */

export function makeSlateV4(aniso) {
  const S = 1024;
  const rows = 10, rowH = S / rows;
  const r = rng(1234);
  const c = makeCanvas(S, S), x = c.getContext('2d');
  const h = makeCanvas(S, S), hx = h.getContext('2d');
  x.fillStyle = '#1e2229'; x.fillRect(0, 0, S, S);
  hx.fillStyle = '#202020'; hx.fillRect(0, 0, S, S);
  for (let row = 0; row < rows; row++) {
    const y0 = row * rowH;
    const off = (row % 2) * 0.5 * 74;
    for (let bx = -off; bx < S; bx += 74) {
      const w = 74, hh = rowH * 1.42;
      const shade = 74 + r() * 54;
      const cool = r() * 16 - 8;
      x.fillStyle = rgba(shade + cool * 0.4, shade + 5 + cool * 0.3, shade + 14 - cool * 0.5);
      x.beginPath();
      x.moveTo(bx + 2, y0 + 2);
      x.lineTo(bx + w - 2, y0 + 2);
      x.lineTo(bx + w - 2 - 6, y0 + hh - 10);
      x.quadraticCurveTo(bx + w / 2, y0 + hh + 6, bx + 8, y0 + hh - 10);
      x.closePath(); x.fill();
      // top light, lower shade, lichen flecks
      const g = x.createLinearGradient(0, y0, 0, y0 + hh);
      g.addColorStop(0, 'rgba(200,215,235,0.16)');
      g.addColorStop(0.5, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.34)');
      x.fillStyle = g; x.fill();
      if (r() > 0.72) {
        x.fillStyle = r() > 0.5 ? 'rgba(150,150,110,0.18)' : 'rgba(110,120,90,0.16)';
        x.beginPath(); x.arc(bx + 15 + r() * 40, y0 + 20 + r() * 40, 3 + r() * 10, 0, Math.PI * 2); x.fill();
      }
      x.strokeStyle = 'rgba(8,10,14,0.55)'; x.lineWidth = 2;
      x.stroke();
      // height: slate stands proud at its centre, hangs lower at the lip
      const hv = 150 + (shade - 100) * 0.7;
      hx.fillStyle = `rgb(${hv | 0},${hv | 0},${hv | 0})`;
      hx.beginPath(); hx.moveTo(bx + 3, y0 + 3); hx.lineTo(bx + w - 3, y0 + 3);
      hx.lineTo(bx + w - 10, y0 + hh - 12);
      hx.quadraticCurveTo(bx + w / 2, y0 + hh + 2, bx + 12, y0 + hh - 12); hx.closePath(); hx.fill();
      const hg = hx.createLinearGradient(0, y0, 0, y0 + hh);
      hg.addColorStop(0, 'rgba(255,255,255,0.30)');
      hg.addColorStop(0.4, 'rgba(255,255,255,0.02)');
      hg.addColorStop(1, 'rgba(0,0,0,0.22)');
      hx.fillStyle = hg; hx.fill();
    }
  }
  const hs = soften(h, 1.0);
  return {
    map: toTex(c, { aniso }),
    normalMap: toTex(heightToNormal(hs, 2.6), { srgb: false, aniso }),
    roughnessMap: toTex(colorToRoughness(c, 150, 46), { srgb: false, aniso }),
    bump: toTex(hs, { srgb: false, aniso }),
    size: S,
  };
}

/* ================================================================== */
/*  Stained glass — double resolution                                   */
/* ================================================================== */

export function makeStainedGlassSetV4(aniso) {
  const set = {
    lancetA: makeLancetTexture(0, 768, 1536),
    lancetB: makeLancetTexture(1, 768, 1536),
    lancetC: makeLancetTexture(2, 768, 1536),
    roseMain: makeRoseTexture(0, 2048),
    roseSmall: makeRoseTexture(1, 1024),
  };
  for (const k of Object.keys(set)) {
    const t = set[k];
    t.anisotropy = aniso;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
  }
  return set;
}

/* ================================================================== */
/*  Clock dial (for the Beffroi & market hall)                         */
/* ================================================================== */

export function makeClockTexture(size = 1024) {
  const S = size;
  const c = makeCanvas(S, S), x = c.getContext('2d');
  const cx = S / 2, cy = S / 2, R = S * 0.46;
  // deep enamelled field
  const bg = x.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
  bg.addColorStop(0, '#26355e'); bg.addColorStop(0.55, '#14213f'); bg.addColorStop(1, '#0a1124');
  x.fillStyle = bg; x.beginPath(); x.arc(cx, cy, R, 0, Math.PI * 2); x.fill();
  // gilded rim rings
  const ring = (rad, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.stroke(); };
  ring(R, S * 0.035, '#d9b262');
  ring(R * 0.955, S * 0.010, '#8f6f34');
  ring(R * 0.80, S * 0.008, 'rgba(217,178,98,0.85)');
  ring(R * 0.52, S * 0.006, 'rgba(217,178,98,0.55)');
  // sunburst rays inside the inner ring
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    x.strokeStyle = i % 2 ? 'rgba(214,177,115,0.40)' : 'rgba(214,177,115,0.18)';
    x.lineWidth = S * 0.003;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * R * 0.24, cy + Math.sin(a) * R * 0.24);
    x.lineTo(cx + Math.cos(a) * R * 0.52, cy + Math.sin(a) * R * 0.52); x.stroke();
  }
  // minute track
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    x.strokeStyle = '#e9cb8c'; x.lineWidth = long ? S * 0.008 : S * 0.0035;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * R * 0.81, cy + Math.sin(a) * R * 0.81);
    x.lineTo(cx + Math.cos(a) * R * (long ? 0.925 : 0.875), cy + Math.sin(a) * R * (long ? 0.925 : 0.875));
    x.stroke();
  }
  // Roman numerals
  const nums = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  x.fillStyle = '#f0d69a';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `600 ${S * 0.105}px Georgia, "Times New Roman", serif`;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    x.save();
    x.translate(cx + Math.cos(a) * R * 0.675, cy + Math.sin(a) * R * 0.675);
    x.rotate(a + Math.PI / 2);
    x.fillText(nums[i], 0, 0);
    x.restore();
  }
  // hands at 10:09
  const hand = (angle, len, w, col) => {
    x.save(); x.translate(cx, cy); x.rotate(angle);
    x.fillStyle = col;
    x.beginPath(); x.moveTo(-w / 2, R * 0.06); x.lineTo(-w * 0.28, -len); x.lineTo(0, -len - w * 1.3);
    x.lineTo(w * 0.28, -len); x.lineTo(w / 2, R * 0.06); x.closePath(); x.fill();
    x.restore();
  };
  hand(((10 + 9 / 60) / 12) * Math.PI * 2, R * 0.50, S * 0.034, '#f6e4b7');
  hand((9 / 60) * Math.PI * 2, R * 0.76, S * 0.024, '#f6e4b7');
  // counterpoise ring & hub
  ring(R * 0.09, S * 0.012, '#d9b262');
  x.fillStyle = '#d9b262'; x.beginPath(); x.arc(cx, cy, R * 0.045, 0, Math.PI * 2); x.fill();
  // outer ornamental beads
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    x.fillStyle = 'rgba(240,214,154,0.75)';
    x.beginPath(); x.arc(cx + Math.cos(a) * R * 0.975, cy + Math.sin(a) * R * 0.975, S * 0.006, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
