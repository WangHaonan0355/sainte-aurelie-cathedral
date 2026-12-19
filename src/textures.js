import * as THREE from 'three';

/* ================================================================== */
/*  Canvas helpers                                                     */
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

function toTexture(canvas, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function rgba(r, g, b, a = 1) { return `rgba(${r | 0},${g | 0},${b | 0},${a})`; }

/* ================================================================== */
/*  Ashlar stone (4 m tile, 0.5 m courses)                             */
/* ================================================================== */

function buildAshlarLayout(seed = 7, S = 1024) {
  const r = rng(seed);
  const rows = 8, rowH = S / rows;
  const blocks = [];
  for (let row = 0; row < rows; row++) {
    let x = -r() * 190;
    while (x < S) {
      const w = 185 + r() * 175;
      blocks.push({ x, y: row * rowH, w, h: rowH, row, v: r(), warm: r(), tint: r() });
      x += w;
    }
  }
  return blocks;
}

function drawWrapped(ctx, x, w, S, fn) {
  fn(x);
  if (x + w > S) fn(x - S);
  if (x < 0) fn(x + S);
}

export function makeAshlarTextures(aniso) {
  const S = 1024;
  const blocks = buildAshlarLayout(7, S);

  /* ---- colour ---- */
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#6b6355'; ctx.fillRect(0, 0, S, S);
  const r = rng(42);
  for (const b of blocks) {
    drawWrapped(ctx, b.x, b.w, S, (x) => {
      const v = (b.v - 0.5) * 36;
      const warm = (b.warm - 0.5) * 13;
      const rr = 187 + v + warm, gg = 178 + v + warm * 0.35, bb = 160 + v - warm * 0.85;
      ctx.fillStyle = rgba(rr, gg, bb);
      ctx.fillRect(x + 2.5, b.y + 2.5, b.w - 5, b.h - 5);
      // sun-bleached top, shaded foot
      const gr = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      gr.addColorStop(0, 'rgba(255,250,236,0.22)');
      gr.addColorStop(0.10, 'rgba(255,250,236,0.03)');
      gr.addColorStop(0.84, 'rgba(50,42,30,0.03)');
      gr.addColorStop(1, 'rgba(50,42,30,0.26)');
      ctx.fillStyle = gr; ctx.fillRect(x + 2.5, b.y + 2.5, b.w - 5, b.h - 5);
      // mottling & stains
      for (let k = 0; k < 15; k++) {
        const px = x + r() * b.w, py = b.y + r() * b.h;
        const rad = 8 + r() * 30;
        const g2 = ctx.createRadialGradient(px, py, 0, px, py, rad);
        const dark = r() > 0.48;
        g2.addColorStop(0, dark ? 'rgba(82,72,54,0.15)' : 'rgba(246,238,218,0.12)');
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
      }
      // pitting
      for (let k = 0; k < 24; k++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(250,242,224,0.09)' : 'rgba(64,54,40,0.13)';
        ctx.fillRect(x + 5 + r() * (b.w - 10), b.y + 5 + r() * (b.h - 10), 1.5 + r() * 2.5, 1.5 + r() * 2.5);
      }
      // worn chipped corner
      if (r() > 0.55) {
        const cx0 = r() > 0.5 ? x + 3 : x + b.w - 3, cy0 = r() > 0.5 ? b.y + 3 : b.y + b.h - 3;
        const cg = ctx.createRadialGradient(cx0, cy0, 0, cx0, cy0, 20 + r() * 16);
        cg.addColorStop(0, 'rgba(58,50,38,0.28)'); cg.addColorStop(1, 'rgba(58,50,38,0)');
        ctx.fillStyle = cg; ctx.fillRect(x + 2, b.y + 2, b.w - 4, b.h - 4);
      }
    });
  }
  // mortar joints
  for (let row = 0; row <= 8; row++) {
    const y = row * 128;
    ctx.fillStyle = 'rgba(70,62,50,0.62)';
    ctx.fillRect(0, y - 2.5, S, 5);
    ctx.fillStyle = 'rgba(248,240,222,0.20)';
    ctx.fillRect(0, y + 2.5, S, 1.8);
    ctx.fillStyle = 'rgba(38,32,24,0.22)';
    ctx.fillRect(0, y - 4.5, S, 2);
  }
  for (const b of blocks) {
    drawWrapped(ctx, b.x, b.w, S, (x) => {
      ctx.fillStyle = 'rgba(70,62,50,0.56)';
      ctx.fillRect(x - 2.5, b.y + 1, 5, b.h - 2);
      ctx.fillStyle = 'rgba(248,240,222,0.16)';
      ctx.fillRect(x + 2.5, b.y + 2, 1.8, b.h - 4);
    });
  }
  // large-scale weathering clouds
  for (let i = 0; i < 50; i++) {
    const x = r() * S, y = r() * S, rad = 70 + r() * 200;
    const g2 = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const dark = r() > 0.42;
    g2.addColorStop(0, dark ? 'rgba(74,66,52,0.12)' : 'rgba(244,236,218,0.09)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // vertical rain streaks
  for (let i = 0; i < 120; i++) {
    const x = r() * S, w = 3 + r() * 14, top = r() * (S - 380), len = 110 + r() * 360;
    const g = ctx.createLinearGradient(0, top, 0, top + len);
    const a = 0.05 + r() * 0.10;
    g.addColorStop(0, `rgba(64,56,44,${a.toFixed(3)})`); g.addColorStop(1, 'rgba(64,56,44,0)');
    ctx.fillStyle = g; ctx.fillRect(x, top, w, len);
  }
  // speckles
  for (let i = 0; i < 7500; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(252,246,230,0.07)' : 'rgba(58,48,36,0.08)';
    ctx.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2);
  }

  /* ---- bump ---- */
  const cb = makeCanvas(S, S), bx = cb.getContext('2d');
  bx.fillStyle = '#3a3a3a'; bx.fillRect(0, 0, S, S);
  const rb = rng(99);
  for (const b of blocks) {
    drawWrapped(bx, b.x, b.w, S, (x) => {
      const v = 152 + (b.v - 0.5) * 30;
      bx.fillStyle = rgba(v, v, v);
      bx.fillRect(x + 3.5, b.y + 3.5, b.w - 7, b.h - 7);
      const bg = bx.createLinearGradient(0, b.y, 0, b.y + b.h);
      bg.addColorStop(0, 'rgba(255,255,255,0.30)');
      bg.addColorStop(0.10, 'rgba(255,255,255,0)');
      bg.addColorStop(0.90, 'rgba(0,0,0,0)');
      bg.addColorStop(1, 'rgba(0,0,0,0.32)');
      bx.fillStyle = bg; bx.fillRect(x + 3.5, b.y + 3.5, b.w - 7, b.h - 7);
      // chiselled noise
      for (let k = 0; k < 15; k++) {
        const px = x + rb() * b.w, py = b.y + rb() * b.h, rad = 8 + rb() * 24;
        const g2 = bx.createRadialGradient(px, py, 0, px, py, rad);
        g2.addColorStop(0, rb() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.16)');
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        bx.fillStyle = g2; bx.beginPath(); bx.arc(px, py, rad, 0, Math.PI * 2); bx.fill();
      }
    });
  }
  for (let i = 0; i < 14000; i++) {
    const v = 116 + rb() * 84;
    bx.fillStyle = rgba(v, v, v, 0.32);
    bx.fillRect(rb() * S, rb() * S, 2, 2);
  }
  return {
    map: toTexture(c, { aniso }),
    bump: toTexture(cb, { srgb: false, aniso }),
  };
}

/* ================================================================== */
/*  Smooth carved limestone (trim)                                     */
/* ================================================================== */

export function makeTrimTextures(aniso) {
  const S = 512;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  ctx.fillStyle = '#c8bfac'; ctx.fillRect(0, 0, S, S);
  const r = rng(133);
  // cloudy limestone mottling
  for (let i = 0; i < 130; i++) {
    const x = r() * S, y = r() * S, rad = 16 + r() * 72;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, r() > 0.5 ? 'rgba(240,232,216,0.20)' : 'rgba(108,96,76,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
  // faint veins
  ctx.strokeStyle = 'rgba(118,106,86,0.15)'; ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = r() * S, y = r() * S;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // water stains & speckles
  for (let i = 0; i < 26; i++) {
    const x = r() * S, w = 3 + r() * 10, top = r() * (S - 140), len = 50 + r() * 120;
    const g = ctx.createLinearGradient(0, top, 0, top + len);
    g.addColorStop(0, 'rgba(82,72,58,0.12)'); g.addColorStop(1, 'rgba(82,72,58,0)');
    ctx.fillStyle = g; ctx.fillRect(x, top, w, len);
  }
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(252,246,232,0.09)' : 'rgba(96,84,66,0.09)';
    ctx.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  const cb = makeCanvas(S, S), bx = cb.getContext('2d');
  bx.fillStyle = '#8a8a8a'; bx.fillRect(0, 0, S, S);
  const rb = rng(77);
  for (let i = 0; i < 120; i++) {
    const x = rb() * S, y = rb() * S, rad = 14 + rb() * 44;
    const g = bx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rb() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bx.fillStyle = g; bx.beginPath(); bx.arc(x, y, rad, 0, Math.PI * 2); bx.fill();
  }
  for (let i = 0; i < 5000; i++) {
    const v = 110 + rb() * 60;
    bx.fillStyle = rgba(v, v, v, 0.42);
    bx.fillRect(rb() * S, rb() * S, 2, 2);
  }
  return { map: toTexture(c, { aniso }), bump: toTexture(cb, { srgb: false, aniso }) };
}

/* ================================================================== */
/*  Slate / lead roof (3 m tile)                                       */
/* ================================================================== */

export function makeSlateTextures(aniso) {
  const S = 512;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(202);
  ctx.fillStyle = '#343d47'; ctx.fillRect(0, 0, S, S);
  // subtle vertical sheets
  const cols = 8, cw = S / cols;
  for (let i = 0; i < cols; i++) {
    const v = 46 + r() * 14;
    const g = ctx.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
    g.addColorStop(0, rgba(v * 0.74, v * 0.86, v * 1.00));
    g.addColorStop(0.18, rgba(v * 1.08, v * 1.14, v * 1.20));
    g.addColorStop(0.82, rgba(v * 0.98, v * 1.04, v * 1.10));
    g.addColorStop(1, rgba(v * 0.68, v * 0.80, v * 0.92));
    ctx.fillStyle = g; ctx.fillRect(i * cw, 0, cw, S);
    // horizontal seams (lead rolls)
    for (let j = 0; j < 8; j++) {
      const y = j * 64 + (i % 2 ? 32 : 0);
      ctx.fillStyle = 'rgba(15,20,28,0.35)'; ctx.fillRect(i * cw, y, cw, 2);
      ctx.fillStyle = 'rgba(170,190,210,0.10)'; ctx.fillRect(i * cw, y + 2, cw, 1.5);
    }
  }
  // patina blotches
  for (let i = 0; i < 70; i++) {
    const x = r() * S, y = r() * S, rad = 15 + r() * 55;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const green = r() > 0.55;
    g.addColorStop(0, green ? 'rgba(84,112,100,0.12)' : 'rgba(20,26,34,0.20)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // rain streaks
  for (let i = 0; i < 40; i++) {
    const x = r() * S, y = r() * S, len = 30 + r() * 130;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, 'rgba(210,225,240,0.08)'); g.addColorStop(1, 'rgba(210,225,240,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, 2 + r() * 3, len);
  }
  // seams
  for (let i = 0; i <= cols; i++) {
    const x = i * cw;
    ctx.fillStyle = 'rgba(12,16,22,0.55)'; ctx.fillRect(x - 2, 0, 4, S);
    ctx.fillStyle = 'rgba(168,190,214,0.18)'; ctx.fillRect(x + 2, 0, 2, S);
  }

  const cb = makeCanvas(S, S), bx = cb.getContext('2d');
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, S, S);
  for (let i = 0; i < cols; i++) {
    const g = bx.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
    g.addColorStop(0, '#5a5a5a'); g.addColorStop(0.5, '#a8a8a8'); g.addColorStop(1, '#5a5a5a');
    bx.fillStyle = g; bx.fillRect(i * cw, 0, cw, S);
    for (let j = 0; j < 8; j++) {
      const y = j * 64 + (i % 2 ? 32 : 0);
      bx.fillStyle = '#3c3c3c'; bx.fillRect(i * cw, y, cw, 3);
    }
    bx.fillStyle = '#3a3a3a'; bx.fillRect(i * cw - 2, 0, 4, S);
  }
  return { map: toTexture(c, { aniso }), bump: toTexture(cb, { srgb: false, aniso }) };
}

/* ================================================================== */
/*  Oak wood                                                           */
/* ================================================================== */

export function makeWoodTextures(aniso) {
  const S = 256;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(303);
  ctx.fillStyle = '#3c2718'; ctx.fillRect(0, 0, S, S);
  const planks = 4, pw = S / planks;
  for (let p = 0; p < planks; p++) {
    const base = 58 + r() * 18;
    ctx.fillStyle = rgba(base * 1.15, base * 0.72, base * 0.42);
    ctx.fillRect(p * pw + 1, 0, pw - 2, S);
    for (let k = 0; k < 40; k++) {
      const x = p * pw + r() * pw, y0 = r() * S, len = 20 + r() * 150;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(25,14,6,0.28)' : 'rgba(140,96,54,0.18)';
      ctx.lineWidth = 0.6 + r() * 1.2;
      ctx.beginPath(); ctx.moveTo(x, y0);
      ctx.bezierCurveTo(x + (r() - 0.5) * 6, y0 + len * 0.3, x + (r() - 0.5) * 6, y0 + len * 0.6, x, y0 + len);
      ctx.stroke();
    }
    // knots
    if (r() > 0.4) {
      const kx = p * pw + pw * (0.3 + r() * 0.4), ky = r() * S;
      for (let q = 0; q < 4; q++) {
        ctx.strokeStyle = `rgba(22,12,5,${0.5 - q * 0.1})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(kx, ky, 4 + q * 4, 7 + q * 6, 0.2, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(10,6,3,0.75)'; ctx.fillRect(p * pw - 1, 0, 2.5, S);
  }
  return { map: toTexture(c, { aniso }) };
}

/* ================================================================== */
/*  Polished checker floor (4 m tile = 4 x 4 one-metre stones)         */
/* ================================================================== */

export function makeFloorTexture(aniso) {
  const S = 512, N = 4, cell = S / N;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(555);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const light = (i + j) % 2 === 0;
    const x = i * cell, y = j * cell;
    const base = light ? [202, 190, 170] : [84, 80, 74];
    const v = (r() - 0.5) * 14;
    ctx.fillStyle = rgba(base[0] + v, base[1] + v, base[2] + v);
    ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    // marble veins
    for (let k = 0; k < 6; k++) {
      let px = x + r() * cell, py = y + r() * cell;
      ctx.strokeStyle = light ? 'rgba(132,116,96,0.18)' : 'rgba(170,168,160,0.15)';
      ctx.lineWidth = 0.8 + r() * 1.4;
      ctx.beginPath(); ctx.moveTo(px, py);
      for (let q = 0; q < 4; q++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; ctx.lineTo(px, py); }
      ctx.stroke();
    }
    // mottling
    for (let k = 0; k < 6; k++) {
      const px = x + r() * cell, py = y + r() * cell, rad = 10 + r() * 30;
      const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
      g.addColorStop(0, light ? 'rgba(255,248,232,0.15)' : 'rgba(150,148,142,0.12)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill();
    }
    // bevel
    ctx.strokeStyle = 'rgba(255,248,232,0.14)'; ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
  }
  // joints
  ctx.fillStyle = 'rgba(28,24,20,0.85)';
  for (let i = 0; i <= N; i++) {
    ctx.fillRect(i * cell - 2, 0, 4, S);
    ctx.fillRect(0, i * cell - 2, S, 4);
  }
  // brass studs at intersections
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    ctx.fillStyle = '#b8964c'; ctx.beginPath(); ctx.arc(i * cell, j * cell, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,190,0.6)'; ctx.beginPath(); ctx.arc(i * cell - 1.5, j * cell - 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  const t = toTexture(c, { aniso });
  return t;
}

/* ================================================================== */
/*  Plaza cobbles (4 m tile)                                           */
/* ================================================================== */

export function makePlazaTexture(aniso) {
  const S = 512, N = 8, cell = S / N;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(808);
  ctx.fillStyle = '#3e3a34'; ctx.fillRect(0, 0, S, S);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell + (j % 2 ? cell * 0.5 : 0);
    const shade = 116 + (r() - 0.5) * 30;
    const warm = (r() - 0.3) * 18;
    for (const ox of [0, -S]) {
      const px = x + ox;
      ctx.fillStyle = rgba(shade + warm, shade + warm * 0.45, shade - 8 - warm * 0.2);
      ctx.beginPath();
      ctx.roundRect(px + 3.5, j * cell + 3.5, cell - 7, cell - 7, 6);
      ctx.fill();
      const g = ctx.createLinearGradient(px, j * cell, px + cell, (j + 1) * cell);
      g.addColorStop(0, 'rgba(250,242,228,0.13)'); g.addColorStop(1, 'rgba(14,12,10,0.24)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(px + 3.5, j * cell + 3.5, cell - 7, cell - 7, 6); ctx.fill();
      // surface mottling
      for (let k = 0; k < 3; k++) {
        const mx = px + 6 + r() * (cell - 12), my = j * cell + 6 + r() * (cell - 12), rad = 6 + r() * 14;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        mg.addColorStop(0, r() > 0.5 ? 'rgba(240,232,216,0.10)' : 'rgba(20,18,14,0.12)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, rad, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(250,242,226,0.06)' : 'rgba(16,14,10,0.10)';
    ctx.fillRect(r() * S, r() * S, 2, 2);
  }
  // damp / moss / age patches
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S, rad = 30 + r() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const moss = r() > 0.5;
    g.addColorStop(0, moss ? 'rgba(52,60,40,0.20)' : 'rgba(30,28,24,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  return toTexture(c, { aniso });
}

export function makeGrassTexture(aniso) {
  const S = 512;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(909);
  ctx.fillStyle = '#414f30'; ctx.fillRect(0, 0, S, S);
  // tonal patches
  for (let i = 0; i < 60; i++) {
    const x = r() * S, y = r() * S, rad = 26 + r() * 80;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const k = r();
    g.addColorStop(0, k > 0.62 ? 'rgba(112,114,64,0.22)' : k > 0.3 ? 'rgba(58,74,40,0.30)' : 'rgba(28,38,22,0.30)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // blades
  const cols = ['#2f3c22', '#3c4c2b', '#57683c', '#667447', '#28341d', '#4e5c36'];
  for (let i = 0; i < 9000; i++) {
    const x = r() * S, y = r() * S, hgt = 2 + r() * 5;
    ctx.strokeStyle = cols[(r() * cols.length) | 0];
    ctx.globalAlpha = 0.35 + r() * 0.4;
    ctx.lineWidth = 1 + r() * 0.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 2.4, y - hgt); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // dry flecks
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = 'rgba(150,142,92,0.28)';
    ctx.fillRect(r() * S, r() * S, 1.5 + r() * 2, 1.5);
  }
  return toTexture(c, { aniso });
}

/* ================================================================== */
/*  Foliage & distant hills silhouettes                                */
/* ================================================================== */

export function makeFoliageTexture(aniso) {
  const S = 256;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(4141);
  ctx.fillStyle = '#3e4f2f'; ctx.fillRect(0, 0, S, S);
  const cols = ['#2c3a22', '#35462a', '#465a35', '#52663c', '#25301c', '#5c6c40'];
  for (let i = 0; i < 3400; i++) {
    const x = r() * S, y = r() * S, rad = 2 + r() * 5;
    ctx.fillStyle = cols[(r() * cols.length) | 0];
    ctx.globalAlpha = 0.35 + r() * 0.45;
    ctx.beginPath(); ctx.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * 3.14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return toTexture(c, { aniso });
}

export function makeHillsTexture() {
  const W = 2048, H = 160;
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const r = rng(5151);
  ctx.clearRect(0, 0, W, H);
  // wrap-safe wave functions (periodic over W)
  const wave = (x, k, ph) => Math.sin(x / W * Math.PI * 2 * k + ph);
  // far ridge
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    const y = 78 + 15 * wave(x, 2, 0.4) + 9 * wave(x, 5, 1.7) + 5 * wave(x, 11, 2.9);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = '#7d9088'; ctx.fill();
  // mid ridge with soft tops
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) {
    const y = 102 + 13 * wave(x, 3, 2.1) + 8 * wave(x, 7, 0.3) + 4 * wave(x, 13, 4.1);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = '#5f7468'; ctx.fill();
  // near woodland silhouette (bumpy canopy)
  ctx.beginPath(); ctx.moveTo(0, H);
  let y0 = 128;
  for (let x = 0; x <= W; x += 4) {
    const base = 126 + 8 * wave(x, 4, 1.1) + 5 * wave(x, 9, 3.3);
    const bump = 5 + 5 * Math.sin(x * 0.55 + Math.sin(x * 0.11) * 2.0) + 2.5 * Math.sin(x * 1.31 + 1.0);
    ctx.lineTo(x, base - bump);
  }
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = '#3f5448'; ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/* ================================================================== */
/*  Stained glass — rose window                                        */
/* ================================================================== */

export const GLASS_PALETTES = {
  blue:   [['#0a1546', '#1e3f9c', '#6f9ee0'], ['#0d1a52', '#2848a8', '#7aa8e8'], ['#081a40', '#1c4a9a', '#6aa0dc']],
  ruby:   [['#420a12', '#96202e', '#d97e72'], ['#52101a', '#a82a36', '#e08a7c'], ['#4a0e18', '#9c2430', '#dc8478']],
  amber:  [['#5c3408', '#bd7a1e', '#efc674'], ['#683c0a', '#c88a28', '#f2d084'], ['#543008', '#b4701c', '#e8be6c']],
  emerald:[['#08312a', '#17705a', '#6cc0a4'], ['#0a3a30', '#1c8068', '#78ccae'], ['#07342e', '#187866', '#70c6a6']],
  violet: [['#1f0f42', '#48308a', '#9a86cc'], ['#26144e', '#523a9a', '#a694d6'], ['#1c1246', '#42348e', '#9284c8']],
  teal:   [['#072638', '#155c78', '#6cb4cc'], ['#0a2e42', '#1a6a88', '#78c0d8'], ['#062838', '#145e76', '#66b0c8']],
};

function fillJewel(ctx, x, y, rx, ry, rot, cols, lead = 6) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (lead > 0) {
    ctx.strokeStyle = '#06070b'; ctx.lineWidth = lead;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  }
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, rx * 0.05, 0, 0, Math.max(rx, ry) * 1.08);
  g.addColorStop(0, cols[2]); g.addColorStop(0.42, cols[1]); g.addColorStop(1, cols[0]);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  // inner facet
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.beginPath(); ctx.ellipse(-rx * 0.18, -ry * 0.22, rx * 0.42, ry * 0.35, 0.2, 0, Math.PI * 2); ctx.fill();
  // dark edge vignette
  const ge = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.55, 0, 0, Math.max(rx, ry));
  ge.addColorStop(0, 'rgba(0,0,0,0)'); ge.addColorStop(1, 'rgba(0,0,0,0.48)');
  ctx.fillStyle = ge;
  ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function addGlassGlints(ctx, W, H, r, count = 90, cx = W / 2, cy = H / 2, clipR = 0) {
  ctx.save();
  if (clipR > 0) { ctx.beginPath(); ctx.arc(cx, cy, clipR, 0, Math.PI * 2); ctx.clip(); }
  for (let i = 0; i < count; i++) {
    const x = r() * W, y = r() * H, len = 8 + r() * 38;
    ctx.strokeStyle = `rgba(255,255,255,${0.04 + r() * 0.10})`;
    ctx.lineWidth = 1 + r() * 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * 0.4, y - len); ctx.stroke();
  }
  ctx.restore();
}

/** Square rose-window glass texture, radial composition. */
export function makeRoseTexture(variant = 0, size = 1024) {
  const c = makeCanvas(size, size), ctx = c.getContext('2d');
  const S = size, cx = S / 2, cy = S / 2, R = S / 2 - 2;
  const P = GLASS_PALETTES;
  const r = rng(variant === 0 ? 1201 : 2402);
  ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

  // deep background
  const bg = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
  bg.addColorStop(0, variant === 0 ? '#12245c' : '#3a1430');
  bg.addColorStop(0.55, variant === 0 ? '#0b1746' : '#26102f');
  bg.addColorStop(1, '#060a1c');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);

  const TAU = Math.PI * 2;

  /* outer ring 0.84 - 1.0 : 24 medallions */
  for (let k = 0; k < 24; k++) {
    const a0 = k * TAU / 24, a1 = (k + 1) * TAU / 24, am = (a0 + a1) / 2;
    const ringCols = [P.ruby, P.amber, P.blue, P.emerald, P.violet, P.teal];
    const rc = ringCols[k % ringCols.length][variant];
    // sector background
    ctx.beginPath();
    ctx.arc(cx, cy, R, a0, a1); ctx.arc(cx, cy, R * 0.84, a1, a0, true); ctx.closePath();
    const sg = ctx.createRadialGradient(cx, cy, R * 0.84, cx, cy, R);
    sg.addColorStop(0, rc[0]); sg.addColorStop(0.55, rc[1]); sg.addColorStop(1, rc[0]);
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = '#06070b'; ctx.lineWidth = S * 0.010; ctx.stroke();
    // medallion jewel
    const mx = cx + Math.cos(am) * R * 0.925, my = cy + Math.sin(am) * R * 0.925;
    fillJewel(ctx, mx, my, R * 0.060, R * 0.060, 0, ringCols[(k + 2) % ringCols.length][variant], S * 0.009);
    fillJewel(ctx, mx, my, R * 0.024, R * 0.024, 0, P.amber[variant], 0);
  }

  /* ring 0.60 - 0.84 : 12 outer petals */
  for (let k = 0; k < 12; k++) {
    const a0 = k * TAU / 12 + TAU / 24, a1 = a0 + TAU / 12;
    const am = (a0 + a1) / 2;
    const sectorCols = k % 2 === 0 ? P.blue[variant] : P.violet[variant];
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.84, a0, a1); ctx.arc(cx, cy, R * 0.60, a1, a0, true); ctx.closePath();
    const sg = ctx.createRadialGradient(cx, cy, R * 0.60, cx, cy, R * 0.84);
    sg.addColorStop(0, sectorCols[0]); sg.addColorStop(0.5, sectorCols[1]); sg.addColorStop(1, sectorCols[0]);
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = '#06070b'; ctx.lineWidth = S * 0.011; ctx.stroke();
    // petal
    const px = cx + Math.cos(am) * R * 0.715, py = cy + Math.sin(am) * R * 0.715;
    const petalPal = [P.amber, P.ruby, P.blue, P.emerald][k % 4][variant];
    fillJewel(ctx, px, py, R * 0.175, R * 0.094, am, petalPal, S * 0.012);
    fillJewel(ctx, px, py, R * 0.112, R * 0.052, am, [petalPal[0], petalPal[1], '#ffffff'], S * 0.006);
    // small flanking drops
    for (const s of [-1, 1]) {
      const ax = cx + Math.cos(a0) * R * 0.78, ay = cy + Math.sin(a0) * R * 0.78;
      fillJewel(ctx, ax, ay, R * 0.032, R * 0.032, 0, P.amber[(k + 1) % 2], S * 0.007);
    }
  }

  /* ring 0.34 - 0.60 : 12 inner petals */
  for (let k = 0; k < 12; k++) {
    const a0 = k * TAU / 12, a1 = a0 + TAU / 12, am = (a0 + a1) / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.60, a0, a1); ctx.arc(cx, cy, R * 0.34, a1, a0, true); ctx.closePath();
    const sc = k % 2 === 0 ? P.teal[variant] : P.emerald[variant];
    const sg = ctx.createRadialGradient(cx, cy, R * 0.34, cx, cy, R * 0.60);
    sg.addColorStop(0, sc[0]); sg.addColorStop(0.5, sc[1]); sg.addColorStop(1, sc[0]);
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = '#06070b'; ctx.lineWidth = S * 0.010; ctx.stroke();
    const px = cx + Math.cos(am) * R * 0.465, py = cy + Math.sin(am) * R * 0.465;
    const pal = [P.ruby, P.amber, P.violet, P.blue][k % 4];
    fillJewel(ctx, px, py, R * 0.120, R * 0.060, am, pal[variant], S * 0.010);
    fillJewel(ctx, px, py, R * 0.062, R * 0.030, am, P.amber[variant], S * 0.005);
    // white-gold bead between petals
    const bx = cx + Math.cos(a0) * R * 0.47, by = cy + Math.sin(a0) * R * 0.47;
    fillJewel(ctx, bx, by, R * 0.026, R * 0.026, 0, P.amber[variant], S * 0.007);
  }

  /* core 0 - 0.34 : sunburst + cross */
  const innerR = R * 0.335;
  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerR);
  if (variant === 0) { cg.addColorStop(0, '#ffe9a8'); cg.addColorStop(0.35, '#e9a630'); cg.addColorStop(0.75, '#8a3a12'); cg.addColorStop(1, '#2a1630'); }
  else { cg.addColorStop(0, '#ffd8c8'); cg.addColorStop(0.35, '#d04a50'); cg.addColorStop(0.75, '#5a1a48'); cg.addColorStop(1, '#1a1438'); }
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, innerR, 0, TAU); ctx.fill();
  // sun rays
  for (let k = 0; k < 24; k++) {
    const a = k * TAU / 24, w = k % 2 === 0 ? 0.085 : 0.045;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a - w) * innerR * 0.37, cy + Math.sin(a - w) * innerR * 0.37);
    ctx.lineTo(cx + Math.cos(a) * innerR * (k % 2 === 0 ? 0.94 : 0.8), cy + Math.sin(a) * innerR * (k % 2 === 0 ? 0.94 : 0.8));
    ctx.lineTo(cx + Math.cos(a + w) * innerR * 0.37, cy + Math.sin(a + w) * innerR * 0.37);
    ctx.closePath();
    ctx.fillStyle = k % 2 === 0 ? 'rgba(255,238,176,0.78)' : 'rgba(255,180,90,0.45)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,7,11,0.85)'; ctx.lineWidth = S * 0.004; ctx.stroke();
  }
  // central medallion
  fillJewel(ctx, cx, cy, R * 0.155, R * 0.155, 0, variant === 0 ? P.amber[variant] : P.ruby[variant], S * 0.012);
  fillJewel(ctx, cx, cy, R * 0.095, R * 0.095, 0, variant === 0 ? P.ruby[variant] : P.blue[variant], S * 0.008);
  // cross / chi-rho
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = S * 0.018; ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(cx, cy - R * 0.082); ctx.lineTo(cx, cy + R * 0.082);
  ctx.moveTo(cx - R * 0.066, cy - R * 0.012); ctx.lineTo(cx + R * 0.066, cy - R * 0.012);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(6,7,11,0.9)'; ctx.lineWidth = S * 0.005;
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.012, cy - R * 0.09); ctx.lineTo(cx - R * 0.012, cy + R * 0.09);
  ctx.moveTo(cx - R * 0.073, cy - R * 0.027); ctx.lineTo(cx + R * 0.073, cy - R * 0.027);
  ctx.stroke();

  /* structural lead rings */
  ctx.strokeStyle = '#05060a';
  for (const [rr, lw] of [[1.0, 0.022], [0.84, 0.020], [0.60, 0.018], [0.34, 0.018]]) {
    ctx.lineWidth = S * lw;
    ctx.beginPath(); ctx.arc(cx, cy, R * rr, 0, TAU); ctx.stroke();
  }
  // double highlight line on rings (glass edge glint)
  ctx.strokeStyle = 'rgba(255,225,170,0.20)';
  for (const rr of [0.845, 0.605, 0.345]) {
    ctx.lineWidth = S * 0.004;
    ctx.beginPath(); ctx.arc(cx, cy, R * rr, 0, TAU); ctx.stroke();
  }
  // 12 main radial leads
  for (let k = 0; k < 12; k++) {
    const a = k * TAU / 12;
    ctx.strokeStyle = '#05060a'; ctx.lineWidth = S * 0.015;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.34, cy + Math.sin(a) * R * 0.34);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,170,0.14)'; ctx.lineWidth = S * 0.003;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a + 0.012) * R * 0.34, cy + Math.sin(a + 0.012) * R * 0.34);
    ctx.lineTo(cx + Math.cos(a + 0.012) * R, cy + Math.sin(a + 0.012) * R); ctx.stroke();
  }
  // 24 thin secondary spokes in outer ring boundary
  for (let k = 0; k < 24; k++) {
    const a = (k + 0.5) * TAU / 24;
    ctx.strokeStyle = 'rgba(5,6,10,0.9)'; ctx.lineWidth = S * 0.007;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.84, cy + Math.sin(a) * R * 0.84);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
  }
  addGlassGlints(ctx, S, S, r, 120, cx, cy, R);
  // rim shading
  const rim = ctx.createRadialGradient(cx, cy, R * 0.80, cx, cy, R);
  rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = rim; ctx.fillRect(0, 0, S, S);
  ctx.restore();

  // outer dark lead border
  ctx.strokeStyle = '#04050a'; ctx.lineWidth = S * 0.028;
  ctx.beginPath(); ctx.arc(cx, cy, R - S * 0.006, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,160,0.35)'; ctx.lineWidth = S * 0.008;
  ctx.beginPath(); ctx.arc(cx, cy, R - S * 0.026, 0, Math.PI * 2); ctx.stroke();

  return toTexture(c, { repeat: false, aniso: 8 });
}

/* ================================================================== */
/*  Stained glass — lancet windows                                     */
/* ================================================================== */

function lancetMedallion(ctx, x, y, r, kind, variant) {
  const P = GLASS_PALETTES;
  const TAU = Math.PI * 2;
  ctx.save();
  // thick dark rim
  ctx.fillStyle = '#05060a'; ctx.beginPath(); ctx.arc(x, y, r + r * 0.16, 0, TAU); ctx.fill();
  // outer decorative bead ring
  const ringPal = [P.amber, P.ruby, P.emerald, P.blue][(kind + variant) % 4];
  const beads = 14;
  for (let k = 0; k < beads; k++) {
    const a = k * TAU / beads - Math.PI / 2;
    fillJewel(ctx, x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08, r * 0.135, r * 0.135, 0, ringPal[variant], 3.2);
  }
  // field
  const fieldPal = [P.blue, P.ruby, P.emerald, P.violet][kind % 4][variant];
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.08, x, y, r);
  g.addColorStop(0, fieldPal[2]); g.addColorStop(0.45, fieldPal[1]); g.addColorStop(1, fieldPal[0]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.94, 0, TAU); ctx.fill();
  // rose petals
  const petals = kind % 2 === 0 ? 8 : 6;
  const petalPal = [P.amber, P.ruby, P.violet, P.blue, P.emerald][(kind + 1) % 5][variant];
  for (let k = 0; k < petals; k++) {
    const a = k * TAU / petals;
    fillJewel(ctx, x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46, r * 0.27, r * 0.135, a, petalPal, 4.5);
  }
  // center jewel / cross
  fillJewel(ctx, x, y, r * 0.30, r * 0.30, 0, P.amber[variant], 4.5);
  if (kind % 3 === 0) {
    ctx.strokeStyle = '#5a1a10'; ctx.lineWidth = r * 0.07;
    ctx.beginPath(); ctx.moveTo(x, y - r * 0.17); ctx.lineTo(x, y + r * 0.17);
    ctx.moveTo(x - r * 0.13, y - r * 0.04); ctx.lineTo(x + r * 0.13, y - r * 0.04); ctx.stroke();
  } else {
    fillJewel(ctx, x, y, r * 0.14, r * 0.14, 0, P.ruby[variant], 0);
  }
  ctx.restore();
}

/** Tall stained-glass panel (UV 0..1). */
export function makeLancetTexture(variant = 0, W = 384, H = 768) {
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const P = GLASS_PALETTES;
  const r = rng(3100 + variant * 97);
  const TAU = Math.PI * 2;
  const borderX = 26, bottomBand = 54;
  ctx.fillStyle = '#060912'; ctx.fillRect(0, 0, W, H);

  /* ---- diamond quarry field ---- */
  const fieldPalettes = variant === 0
    ? [P.blue[0], P.blue[1], P.violet[0], P.violet[1], P.teal[0], P.blue[0], P.ruby[0]]
    : variant === 1
      ? [P.ruby[0], P.ruby[1], P.blue[0], P.violet[0], P.amber[0], P.ruby[0], P.blue[1]]
      : [P.teal[0], P.teal[1], P.emerald[0], P.amber[0], P.blue[0], P.violet[0], P.emerald[1]];
  ctx.save();
  ctx.beginPath(); ctx.rect(borderX, 0, W - borderX * 2, H - bottomBand); ctx.clip();
  const dw = 46, dh = 66;
  for (let j = -1; j < H / (dh / 2) + 2; j++) {
    for (let i = -1; i < W / dw + 2; i++) {
      const cx = borderX - dw * 0.5 + i * dw + (j % 2 ? dw * 0.5 : 0);
      const cy = j * (dh / 2);
      const pal = fieldPalettes[(r() * fieldPalettes.length) | 0];
      const v = 0.78 + r() * 0.42;
      // diamond gradient
      const g = ctx.createLinearGradient(cx - dw * 0.4, cy - dh * 0.45, cx + dw * 0.4, cy + dh * 0.45);
      g.addColorStop(0, pal[2] || pal[1]);
      g.addColorStop(0.45, mixHex(pal[1], '#000000', 1 - v * 0.75));
      g.addColorStop(1, pal[0]);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, cy - dh / 2); ctx.lineTo(cx + dw / 2, cy); ctx.lineTo(cx, cy + dh / 2); ctx.lineTo(cx - dw / 2, cy);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#05070d'; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, cy - dh / 2 + 3); ctx.lineTo(cx + dw / 2 - 3, cy); ctx.stroke();
    }
  }
  ctx.restore();

  /* ---- border columns ---- */
  const borderCols = [P.amber, P.ruby, P.blue, P.emerald, P.violet, P.teal];
  const cell = 32;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : W - borderX;
    for (let j = 0; j < H / cell; j++) {
      const pal = borderCols[(j + variant + side) % borderCols.length][variant];
      // colored square
      ctx.fillStyle = '#05070d'; ctx.fillRect(x0, j * cell, borderX, cell);
      const g = ctx.createLinearGradient(x0, j * cell, x0 + borderX, (j + 1) * cell);
      g.addColorStop(0, pal[2]); g.addColorStop(0.45, pal[1]); g.addColorStop(1, pal[0]);
      ctx.fillStyle = g; ctx.fillRect(x0 + 4, j * cell + 4, borderX - 8, cell - 8);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
      ctx.strokeRect(x0 + 6, j * cell + 6, borderX - 12, cell - 12);
    }
    ctx.fillStyle = '#05070d'; ctx.fillRect(side === 0 ? borderX - 3 : W - borderX - 1, 0, 5, H - bottomBand);
    ctx.fillStyle = 'rgba(255,225,170,0.28)';
    ctx.fillRect(side === 0 ? borderX + 3 : W - borderX - 4, 0, 2, H - bottomBand);
  }

  /* ---- bottom band with quatrefoils ---- */
  const by = H - bottomBand;
  ctx.fillStyle = '#05070d'; ctx.fillRect(0, by, W, bottomBand);
  const bw = (W - 52) / 4;
  for (let k = 0; k < 4; k++) {
    const cx = 26 + bw * (k + 0.5), cy = by + bottomBand / 2;
    const pal = [P.amber, P.ruby, P.emerald, P.blue][(k + variant) % 4][variant];
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, bw * 0.42);
    g.addColorStop(0, pal[2]); g.addColorStop(0.5, pal[1]); g.addColorStop(1, pal[0]);
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let p = 0; p < 4; p++) {
      const a = p * Math.PI / 2 + Math.PI / 4;
      ctx.arc(cx + Math.cos(a) * bw * 0.19, cy + Math.sin(a) * bw * 0.19, bw * 0.23, 0, TAU);
    }
    ctx.fill();
    ctx.strokeStyle = '#05070d'; ctx.lineWidth = 5; ctx.stroke();
    fillJewel(ctx, cx, cy, bw * 0.12, bw * 0.12, 0, P.amber[variant], 3);
  }

  /* ---- medallions ---- */
  const kinds = [0, 1, 2, 3];
  const ys = [H * 0.155, H * 0.385, H * 0.615, H * 0.83];
  const rs = [W * 0.19, W * 0.205, W * 0.205, W * 0.16];
  // golden rays ascending behind the top medallion
  ctx.save();
  ctx.beginPath(); ctx.rect(borderX, 0, W - borderX * 2, H - bottomBand); ctx.clip();
  for (let k = 0; k < 18; k++) {
    const a = -Math.PI * 0.92 + k * Math.PI * 0.92 / 17;
    ctx.strokeStyle = k % 2 === 0 ? 'rgba(255,215,130,0.34)' : 'rgba(255,175,80,0.22)';
    ctx.lineWidth = k % 2 === 0 ? 7 : 4;
    ctx.beginPath(); ctx.moveTo(W / 2, ys[0]);
    ctx.lineTo(W / 2 + Math.cos(a) * W, ys[0] + Math.sin(a) * W); ctx.stroke();
  }
  // little pendant jewels between medallions
  for (let k = 0; k < 3; k++) {
    const my = (ys[k] + ys[k + 1]) / 2;
    fillJewel(ctx, W / 2, my, W * 0.07, W * 0.11, 0, [P.amber, P.ruby, P.violet][(k + variant) % 3][variant], 4);
    fillJewel(ctx, W / 2, my, W * 0.03, W * 0.05, 0, P.amber[variant], 2);
    for (const sx of [-1, 1]) fillJewel(ctx, W / 2 + sx * W * 0.23, my, W * 0.045, W * 0.06, 0, [P.blue, P.emerald, P.ruby][(k + variant) % 3][variant], 3.5);
  }
  for (let k = 0; k < 4; k++) {
    lancetMedallion(ctx, W / 2, ys[k], rs[k], kinds[(k + variant) % 4], variant);
  }
  // vertical lead seams
  ctx.strokeStyle = '#05070d'; ctx.lineWidth = 5;
  for (const sx of [W * 0.19, W * 0.81]) {
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H - bottomBand); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx + 4, 0); ctx.lineTo(sx + 4, H - bottomBand); ctx.stroke();
    ctx.strokeStyle = '#05070d'; ctx.lineWidth = 5;
  }
  ctx.restore();

  addGlassGlints(ctx, W, H, r, 90);

  // subtle edge shading (lead came)
  const vg = ctx.createLinearGradient(0, 0, W, 0);
  vg.addColorStop(0, 'rgba(0,0,0,0.35)'); vg.addColorStop(0.12, 'rgba(0,0,0,0)');
  vg.addColorStop(0.88, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  // top outer frame
  ctx.strokeStyle = 'rgba(5,7,13,0.8)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, W - 8, H - 8);

  return toTexture(c, { repeat: false, aniso: 8 });
}

function mixHex(a, b, t) {
  const pa = hexToRgb(a), pb = hexToRgb(b);
  return rgba(pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, pa[2] + (pb[2] - pa[2]) * t);
}
function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/* ================================================================== */
/*  Vault fresco: lapis blue with gilded stars (3 m tile)              */
/* ================================================================== */

export function makeVaultTexture(aniso) {
  const S = 512;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(606);
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#142a58'); g.addColorStop(0.5, '#1c3466'); g.addColorStop(1, '#11244c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // cloudy plaster variation
  for (let i = 0; i < 40; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 60;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, r() > 0.5 ? 'rgba(80,120,190,0.18)' : 'rgba(8,18,44,0.22)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // gilded stars + tiny dots (tileable: wrap copies)
  const drawStar = (x, y, rad, pts = 8, col = '#e6b95a') => {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) {
      const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? rad : rad * 0.38;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,245,210,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  const stars = [];
  for (let i = 0; i < 26; i++) stars.push({ x: r() * S, y: r() * S, rad: 6 + r() * 9, star: r() > 0.35 });
  for (const s of stars) {
    for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
      const x = s.x + ox, y = s.y + oy;
      if (x < -20 || x > S + 20 || y < -20 || y > S + 20) continue;
      if (s.star) drawStar(x, y, s.rad, 8, '#d8ad55');
      else { ctx.fillStyle = 'rgba(222,182,96,0.85)'; ctx.beginPath(); ctx.arc(x, y, s.rad * 0.35, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(218,180,100,0.55)';
    ctx.beginPath(); ctx.arc(r() * S, r() * S, 1.5 + r() * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  return toTexture(c, { aniso });
}

/* ================================================================== */
/*  Rose petal relief / other small utility textures                   */
/* ================================================================== */

export function makeStainedGlassSet(aniso) {
  const set = {
    lancetA: makeLancetTexture(0),
    lancetB: makeLancetTexture(1),
    lancetC: makeLancetTexture(2),
    roseMain: makeRoseTexture(0, 1024),
    roseSmall: makeRoseTexture(1, 768),
  };
  for (const k of Object.keys(set)) set[k].anisotropy = aniso;
  return set;
}

/* ================================================================== */
/*  Town scene textures: street setts, water, awnings, banners         */
/* ================================================================== */

export function makeRoadTexture(aniso) {
  const S = 512, N = 9, cell = S / N;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(4242);
  ctx.fillStyle = '#3c3832'; ctx.fillRect(0, 0, S, S);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * cell + (j % 2 ? cell * 0.5 : 0);
    const shade = 128 + (r() - 0.5) * 34;
    const warm = (r() - 0.35) * 16;
    for (const ox of [0, -S]) {
      const px = x + ox, py = j * cell;
      ctx.fillStyle = rgba(shade + warm, shade + warm * 0.5, shade - 10 - warm * 0.15);
      ctx.beginPath(); ctx.roundRect(px + 2.5, py + 2.5, cell - 5, cell - 5, 4); ctx.fill();
      const g = ctx.createLinearGradient(px, py, px + cell, py + cell);
      g.addColorStop(0, 'rgba(250,242,228,0.12)'); g.addColorStop(1, 'rgba(12,10,8,0.24)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(px + 2.5, py + 2.5, cell - 5, cell - 5, 4); ctx.fill();
      // wear & damp speckle
      for (let k = 0; k < 4; k++) {
        const mx = px + 5 + r() * (cell - 10), my = py + 5 + r() * (cell - 10), rad = 4 + r() * 9;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        mg.addColorStop(0, r() > 0.5 ? 'rgba(240,232,214,0.10)' : 'rgba(18,16,12,0.13)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, rad, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // wheel-wear streaks + damp patches
  for (let i = 0; i < 18; i++) {
    const x = r() * S, w = 10 + r() * 30, y0 = r() * S, len = 80 + r() * 200;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, 'rgba(30,26,20,0.10)'); g.addColorStop(0.5, 'rgba(30,26,20,0.02)'); g.addColorStop(1, 'rgba(30,26,20,0.08)');
    ctx.fillStyle = g; ctx.fillRect(x, y0, w, len);
  }
  for (let i = 0; i < 1100; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(250,242,226,0.06)' : 'rgba(14,12,10,0.10)';
    ctx.fillRect(r() * S, r() * S, 2, 2);
  }
  return toTexture(c, { aniso });
}

export function makeWaterTextures(aniso) {
  const S = 512;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(7331);
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#1b3941'); g.addColorStop(0.5, '#204651'); g.addColorStop(1, '#173039');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  // large soft tonal patches
  for (let i = 0; i < 42; i++) {
    const x = r() * S, y = r() * S, rad = 40 + r() * 110;
    const gg = ctx.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, r() > 0.5 ? 'rgba(120,160,165,0.12)' : 'rgba(6,16,22,0.16)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // ripple strokes (wrap on X)
  for (let i = 0; i < 170; i++) {
    const x0 = r() * S, y0 = r() * S, len = 26 + r() * 120, amp = 1.2 + r() * 4.2, ph = r() * 6.28;
    const light = r() > 0.46;
    ctx.strokeStyle = light ? `rgba(196,224,224,${(0.05 + r() * 0.13).toFixed(3)})` : `rgba(5,16,22,${(0.06 + r() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 1 + r() * 2.0;
    for (const ox of [0, -S, S]) {
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, x = x0 + ox + t * len, y = y0 + Math.sin(t * 6.28 + ph) * amp;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  // sparkle specks
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = 'rgba(225,242,242,0.28)';
    ctx.fillRect(r() * S, r() * S, 1 + r() * 2.4, 1);
  }
  const cb = makeCanvas(S, S), bx = cb.getContext('2d');
  const rb = rng(9191);
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) {
    const x = rb() * S, y = rb() * S, rad = 30 + rb() * 90;
    const gg = bx.createRadialGradient(x, y, 0, x, y, rad);
    gg.addColorStop(0, rb() > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    bx.fillStyle = gg; bx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 220; i++) {
    const x0 = rb() * S, y0 = rb() * S, len = 30 + rb() * 130, amp = 1.5 + rb() * 4.5, ph = rb() * 6.28;
    const light = rb() > 0.5;
    bx.strokeStyle = light ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)';
    bx.lineWidth = 1.2 + rb() * 2.2;
    for (const ox of [0, -S, S]) {
      bx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, x = x0 + ox + t * len, y = y0 + Math.sin(t * 6.28 + ph) * amp;
        if (k === 0) bx.moveTo(x, y); else bx.lineTo(x, y);
      }
      bx.stroke();
    }
  }
  return { map: toTexture(c, { aniso }), bump: toTexture(cb, { srgb: false, aniso }) };
}

export function makeStripeTexture(colA, colB, n = 8) {
  const S = 256, w = S / n;
  const c = makeCanvas(S, S), ctx = c.getContext('2d');
  const r = rng(colA.length * 131 + n);
  ctx.fillStyle = colB; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i += 2) { ctx.fillStyle = colA; ctx.fillRect(i * w, 0, w, S); }
  // woven shading + seam lines
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i <= n; i++) {
    ctx.fillStyle = 'rgba(30,22,14,0.28)'; ctx.fillRect(i * w - 1.5, 0, 3, S);
    ctx.fillStyle = 'rgba(255,248,232,0.12)'; ctx.fillRect(i * w + 1.5, 0, 1.5, S);
  }
  for (let y = 0; y < S; y += 3) {
    ctx.fillStyle = `rgba(0,0,0,${(0.03 + r() * 0.05).toFixed(3)})`;
    ctx.fillRect(0, y, S, 1);
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,250,236,0.07)' : 'rgba(24,18,12,0.08)';
    ctx.fillRect(r() * S, r() * S, 1.6, 1.6);
  }
  return toTexture(c, { aniso: 4 });
}

export function makeBannerTexture(base = '#1d3159', accent = '#c8a24a') {
  const W = 192, H = 640;
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const r = rng(1212 + base.charCodeAt(1) * 7);
  // cloth base + vertical fold shading
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, base); g.addColorStop(0.55, base); g.addColorStop(1, '#0b1324');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) {
    const x = (i / 9) * W + r() * 8, ww = 6 + r() * 16;
    const fg = ctx.createLinearGradient(x - ww, 0, x + ww, 0);
    fg.addColorStop(0, 'rgba(0,0,0,0)');
    fg.addColorStop(0.5, i % 2 ? 'rgba(255,255,255,0.075)' : 'rgba(0,0,0,0.20)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg; ctx.fillRect(x - ww, 0, ww * 2, H);
  }
  // gold border
  ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.strokeRect(11, 11, W - 22, H - 22);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(18, 18, W - 36, H - 36);
  // small finials at border corners
  const dot = (x, y, rad) => { ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); };
  ctx.fillStyle = accent;
  for (const [dx, dy] of [[11, 11], [W - 11, 11], [11, H - 11], [W - 11, H - 11]]) dot(dx, dy, 7);
  // fleur-de-lis emblem
  const cx = W / 2, cy = H * 0.40;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1.32, 1.32);
  ctx.fillStyle = accent;
  // centre petal
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(26, -24, 25, 10, 0, 34);
  ctx.bezierCurveTo(-25, 10, -26, -24, 0, -62);
  ctx.fill();
  // side petals
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 10, 20);
    ctx.bezierCurveTo(s * 60, 16, s * 56, -36, s * 27, -40);
    ctx.bezierCurveTo(s * 40, -14, s * 30, 5, s * 9, 12);
    ctx.fill();
  }
  // band
  ctx.fillRect(-35, 24, 70, 12);
  // tails
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 4, 38);
    ctx.bezierCurveTo(s * 26, 42, s * 34, 54, s * 26, 68);
    ctx.bezierCurveTo(s * 22, 56, s * 12, 50, s * 3, 48);
    ctx.fill();
  }
  ctx.restore();
  // crown above
  ctx.save(); ctx.translate(cx, H * 0.215); ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-30, 12); ctx.lineTo(-36, -8); ctx.lineTo(-17, 2); ctx.lineTo(-14, -18); ctx.lineTo(0, 2);
  ctx.lineTo(14, -18); ctx.lineTo(17, 2); ctx.lineTo(36, -8); ctx.lineTo(30, 12); ctx.closePath(); ctx.fill();
  ctx.fillRect(-30, 14, 60, 7);
  ctx.restore();
  // bottom band with three small diamonds + fringe
  ctx.fillStyle = accent;
  for (let i = 0; i < 3; i++) {
    const x = W / 2 + (i - 1) * 44, y = H - 72;
    ctx.beginPath(); ctx.moveTo(x, y - 12); ctx.lineTo(x + 10, y); ctx.lineTo(x, y + 12); ctx.lineTo(x - 10, y); ctx.closePath(); ctx.fill();
  }
  const fn = 18;
  for (let i = 0; i < fn; i++) {
    ctx.fillStyle = i % 2 ? accent : 'rgba(200,162,74,0.55)';
    const x = 22 + i * ((W - 44) / fn);
    ctx.fillRect(x, H - 30, 3, 26);
  }
  // cloth grain
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(r() * W, r() * H, 1.6, 1.6);
  }
  return toTexture(c, { aniso: 4, repeat: false });
}
