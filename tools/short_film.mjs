// Douyin short film renderer (vertical 1080x1920 @30fps) for the Sainte-Aurélie scene.
// usage:
//   node tools/short_film.mjs stills <outDir> [--w 540 --h 960] [--shots id,id]
//   node tools/short_film.mjs frames <outDir> [--w 1080 --h 1920 --fps 30] [--from 0 --to 911] [--force]
// Resumable: existing frames > 5 KB are skipped unless --force.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, existsSync, statSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2];
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
const outDir = resolve(process.argv[3] || join(here, '..', 'movie_short', mode === 'stills' ? 'stills' : 'frames'));
mkdirSync(outDir, { recursive: true });
const W = Number(arg('w', mode === 'stills' ? 540 : 1080)), H = Number(arg('h', mode === 'stills' ? 960 : 1920));
const FPS = Number(arg('fps', 30));

/* ------------------------------------------------------------------ shot list */
const SHOTS = [
  {
    id: 'hook_hero', dur: 3.4, t: 5.0, reflect: 0, caption: '',
    cam: { p0: [78, 44, 126], p1: [66, 39, 110], t0: [-2, 44, -3], t1: [-2, 43, -2], f0: 58, f1: 55 },
    sky: { cTop: '#26265e', cHorizon: '#ff7c4c', cBottom: '#7a4e50', sunColor: '#ffad6c', cloudCol: '#ffe2d4', cloudShade: '#382c6e', cloudAmt: 1.0, uStorm: 0.30, uTime: 12.8, sunGlow: 40, sunSize: 0.0011, sunPower: 0.88 },
    sun: { pos: [-206, 58, -122], color: '#ffa268', intensity: 4.0 },
    hemi: { sky: '#cf9faf', ground: '#463a55', intensity: 0.46 }, fog: { color: '#dc958e', near: 200, far: 800 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.85, vignette: 0.40 }, exposure: 1.05, bloom: { strength: 0.30, threshold: 0.82 },
  },
  {
    id: 'city_golden', dur: 1.6, t: 5.0, reflect: 0, caption: '480 万面 · 一座城的黄昏',
    cam: { p0: [96, 60, 176], p1: [86, 55, 156], t0: [-4, 30, 26], t1: [-4, 30, 26], f0: 50, f1: 48 },
    sky: { cTop: '#343a78', cHorizon: '#ff9e5c', cBottom: '#8b5a4c', sunColor: '#ffb770', cloudCol: '#ffe6d4', cloudShade: '#3e2e76', cloudAmt: 1.0, uStorm: 0.28, uTime: 7.6, sunGlow: 30, sunSize: 0.0009, sunPower: 0.78 },
    sun: { pos: [-238, 66, 52], color: '#ffb574', intensity: 4.6 },
    hemi: { sky: '#e8b68d', ground: '#5c4a54', intensity: 0.50 }, fog: { color: '#e8aa7f', near: 190, far: 780 },
    grade: { sat: 1.08, contrast: 1.13, warm: 0.9, vignette: 0.36 }, exposure: 1.07, bloom: { strength: 0.22, threshold: 0.85 },
  },
  {
    id: 'river_gold', dur: 1.7, t: 44.5, reflect: 'river', caption: '河面反射？实时算的',
    cam: { p0: [50, 1.5, 150.7], p1: [44, 1.2, 150.3], t0: [6, 4.0, 148.3], t1: [3, 3.8, 148.1], f0: 52, f1: 50 },
    sky: { cTop: '#322c6b', cHorizon: '#ff8a58', cBottom: '#7c5250', sunColor: '#ffb06a', cloudCol: '#ffd6b8', cloudShade: '#3e2e76', cloudAmt: 1.0, uStorm: 0.26, uTime: 8.8, sunGlow: 44, sunSize: 0.0013, sunPower: 0.9 },
    sun: { pos: [-195, 56, 8], color: '#ffa868', intensity: 4.2 },
    hemi: { sky: '#d7a2ae', ground: '#4a3a52', intensity: 0.47 }, fog: { color: '#e49a86', near: 180, far: 760 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.88, vignette: 0.38 }, exposure: 1.05, bloom: { strength: 0.26, threshold: 0.84 },
  },
  {
    id: 'river_moon', dur: 1.6, t: 91.2, reflect: 'river', caption: '月夜 · 灯火与倒影',
    cam: { p0: [-60, 0.6, 136.2], p1: [-52, 0.4, 137.6], t0: [8, 3.2, 149.8], t1: [10, 3.4, 149.4], f0: 52, f1: 50 },
    grade: { sat: 1.08, contrast: 1.08, warm: 0.35, vignette: 0.42 }, exposure: 1.15, bloom: { strength: 0.42, threshold: 0.82 },
  },
  {
    id: 'snow_cathedral', dur: 1.6, t: 74.2, reflect: 0, caption: '初雪落进哥特尖顶',
    cam: { p0: [0, 20, 128], p1: [0, 19, 118], t0: [0, 44, 10], t1: [0, 44, 10], f0: 58, f1: 56 },
  },
  {
    id: 'storm', dur: 1.5, t: 54.8, reflect: 0, caption: '雷雨压城', noBirds: true,
    cam: { p0: [-22, 3.2, 70], p1: [-16, 3.4, 62], t0: [0, 44, 14], t1: [0, 45, 14], f0: 64, f1: 62 },
  },
  {
    id: 'nave', dur: 1.5, t: 82.2, reflect: 0, caption: '33 米高的中殿穹顶',
    cam: { p0: [0.4, 2.6, 30], p1: [0.4, 3.0, 24], t0: [0, 12.5, -22], t1: [0.4, 13, -22], f0: 60, f1: 56 },
  },
  {
    id: 'belfry_pink', dur: 1.6, t: 5.0, reflect: 0, caption: '钟楼 · 火烧云',
    cam: { p0: [22, 9, 314], p1: [18, 10, 320], t0: [0, 40, 380], t1: [0, 41, 380], f0: 64, f1: 60 },
    sky: { cTop: '#2a2862', cHorizon: '#ff786c', cBottom: '#7a4b5c', sunColor: '#ff9a76', cloudCol: '#ffe0d6', cloudShade: '#3a2c70', cloudAmt: 1.0, uStorm: 0.30, uTime: 11.5, sunGlow: 36, sunSize: 0.0010, sunPower: 0.72 },
    sun: { pos: [-228, 54, 10], color: '#ff9b6a', intensity: 3.9 },
    hemi: { sky: '#c89ab0', ground: '#4a3a55', intensity: 0.47 }, fog: { color: '#dd8e97', near: 190, far: 780 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.85, vignette: 0.40 }, exposure: 1.05, bloom: { strength: 0.27, threshold: 0.83 },
  },
  {
    id: 'windmill', dur: 1.5, t: 5.0, reflect: 0, caption: '丘上风车 · 夕阳', noBirds: true,
    cam: { p0: [104, 14.5, 411], p1: [100, 15, 406], t0: [131, 17, 437], t1: [131, 17, 437], f0: 50, f1: 47 },
    sky: { cTop: '#343a78', cHorizon: '#ff9a5c', cBottom: '#8a5a4c', sunColor: '#ffb46e', cloudCol: '#ffe6d4', cloudShade: '#3a2c72', cloudAmt: 1.0, uStorm: 0.28, uTime: 6.6, sunGlow: 36, sunSize: 0.0012, sunPower: 0.86 },
    sun: { pos: [300, 56, 560], color: '#ff9a5a', intensity: 3.6 },
    hemi: { sky: '#e4b28a', ground: '#5a4a50', intensity: 0.50 }, fog: { color: '#e3a67c', near: 200, far: 820 },
    grade: { sat: 1.08, contrast: 1.12, warm: 0.9, vignette: 0.34 }, exposure: 1.06, bloom: { strength: 0.24, threshold: 0.84 },
  },
  {
    id: 'hero_golden', dur: 1.5, t: 5.0, reflect: 0, caption: '三塔同框 · 金橙晚霞',
    cam: { p0: [78, 40, 118], p1: [68, 38, 104], t0: [-2, 41, -2], t1: [-2, 41, -2], f0: 58, f1: 55 },
    sky: { cTop: '#343a78', cHorizon: '#ff9e5c', cBottom: '#8b5a4c', sunColor: '#ffb770', cloudCol: '#ffe6d4', cloudShade: '#3e2e76', cloudAmt: 1.0, uStorm: 0.28, uTime: 7.6, sunGlow: 30, sunSize: 0.0009, sunPower: 0.78 },
    sun: { pos: [-238, 66, 52], color: '#ffb574', intensity: 4.6 },
    hemi: { sky: '#e8b68d', ground: '#5c4a54', intensity: 0.50 }, fog: { color: '#e8aa7f', near: 190, far: 780 },
    grade: { sat: 1.08, contrast: 1.13, warm: 0.9, vignette: 0.36 }, exposure: 1.07, bloom: { strength: 0.22, threshold: 0.85 },
  },
  {
    id: 'apse_purple', dur: 1.5, t: 5.0, reflect: 0, caption: '后殿 · 紫霞与窗灯', nightT: 0.36,
    cam: { p0: [-60, 28, -94], p1: [-50, 27, -84], t0: [0, 34, -22], t1: [0, 34, -22], f0: 58, f1: 55 },
    sky: { cTop: '#141a46', cHorizon: '#f47a8c', cBottom: '#563e58', sunColor: '#ffae90', cloudCol: '#ffc4d2', cloudShade: '#2e2c6a', cloudAmt: 1.0, uStorm: 0.30, uTime: 3.6, sunGlow: 34, sunSize: 0.0010, sunPower: 0.75 },
    sun: { pos: [-18, 42, 240], color: '#ffa184', intensity: 2.9 },
    hemi: { sky: '#67629e', ground: '#272234', intensity: 0.34 }, fog: { color: '#575380', near: 200, far: 760 },
    grade: { sat: 1.10, contrast: 1.08, warm: 0.55, vignette: 0.42 }, exposure: 1.16, bloom: { strength: 0.36, threshold: 0.80 },
  },
  {
    id: 'flank_gold', dur: 1.5, t: 5.0, reflect: 0, caption: '飞扶壁 · 逆光金霞', noBirds: true,
    cam: { p0: [60, 19, 24], p1: [52, 20, 22], t0: [8, 27, -1], t1: [8, 27, -1], f0: 54, f1: 52 },
    sky: { cTop: '#2e2a66', cHorizon: '#ff8a58', cBottom: '#7c5250', sunColor: '#ffb06a', cloudCol: '#ffd8bc', cloudShade: '#3a2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 8.8, sunGlow: 42, sunSize: 0.0012, sunPower: 0.88 },
    sun: { pos: [-232, 60, 2], color: '#ffa565', intensity: 4.3 },
    hemi: { sky: '#d7a2ae', ground: '#4a3a52', intensity: 0.47 }, fog: { color: '#e49a86', near: 180, far: 760 },
    grade: { sat: 1.12, contrast: 1.13, warm: 0.88, vignette: 0.38 }, exposure: 1.05, bloom: { strength: 0.28, threshold: 0.83 },
  },
  {
    id: 'city_new', dur: 1.5, t: 5.0, reflect: 0, caption: '新城 · 57 栋房起于黄昏',
    cam: { p0: [96, 60, 238], p1: [88, 56, 224], t0: [-4, 30, 334], t1: [-4, 30, 334], f0: 52, f1: 50 },
    sky: { cTop: '#343a78', cHorizon: '#ff9c60', cBottom: '#8a5a4c', sunColor: '#ffb46e', cloudCol: '#ffe4d0', cloudShade: '#3e2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 4.2, sunGlow: 32, sunSize: 0.0009, sunPower: 0.80 },
    sun: { pos: [-236, 60, 40], color: '#ffb170', intensity: 4.4 },
    hemi: { sky: '#e4b28a', ground: '#5a4a50', intensity: 0.50 }, fog: { color: '#e3a67c', near: 200, far: 820 },
    grade: { sat: 1.08, contrast: 1.12, warm: 0.9, vignette: 0.34 }, exposure: 1.06, bloom: { strength: 0.22, threshold: 0.85 },
  },
  {
    id: 'dawn_snow', dur: 1.6, t: 105.5, reflect: 0, caption: '雪后第一天',
    cam: { p0: [70, 46, 136], p1: [62, 42, 122], t0: [0, 28, 24], t1: [0, 28, 24], f0: 52, f1: 50 },
  },
  {
    id: 'mill_river', dur: 1.5, t: 5.0, reflect: 'river', caption: '水车磨坊与河', noBirds: true,
    cam: { p0: [88, 6.2, 146], p1: [84, 6.0, 143], t0: [115, 7.2, 130], t1: [115, 7.2, 130], f0: 50, f1: 48 },
    sky: { cTop: '#2e2a66', cHorizon: '#ff8a58', cBottom: '#7c5250', sunColor: '#ffb06a', cloudCol: '#ffd8bc', cloudShade: '#3a2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 9.8, sunGlow: 40, sunSize: 0.0011, sunPower: 0.85 },
    sun: { pos: [-232, 58, 10], color: '#ffa565', intensity: 4.2 },
    hemi: { sky: '#d7a2ae', ground: '#4a3a52', intensity: 0.47 }, fog: { color: '#e49a86', near: 180, far: 760 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.88, vignette: 0.38 }, exposure: 1.05, bloom: { strength: 0.26, threshold: 0.84 },
  },
  {
    id: 'snow_avenue', dur: 1.5, t: 64.5, reflect: 0, caption: '雪夜长街',
    cam: { p0: [0, 3.2, 198], p1: [0, 3.4, 188], t0: [0, 12, 140], t1: [0, 13, 138], f0: 52, f1: 50 },
  },
  {
    id: 'finale', dur: 3.8, t: 5.0, reflect: 0, caption: '',
    cam: { p0: [164, 92, 342], p1: [190, 112, 386], t0: [-6, 28, 120], t1: [-6, 24, 120], f0: 56, f1: 54 },
    sky: { cTop: '#2c2a64', cHorizon: '#ff8a5e', cBottom: '#7c5050', sunColor: '#ffb46e', cloudCol: '#ffe2d2', cloudShade: '#3c2e76', cloudAmt: 1.0, uStorm: 0.28, uTime: 5.2, sunGlow: 34, sunSize: 0.0010, sunPower: 0.80 },
    sun: { pos: [-238, 62, 20], color: '#ffb070', intensity: 4.4 },
    hemi: { sky: '#d9a6aa', ground: '#4a3c50', intensity: 0.47 }, fog: { color: '#df9a88', near: 220, far: 860 },
    grade: { sat: 1.10, contrast: 1.12, warm: 0.88, vignette: 0.38 }, exposure: 1.06, bloom: { strength: 0.24, threshold: 0.84 },
  },
];
const fpsInt = Math.round(FPS);
const shotFrames = SHOTS.map((s) => Math.round(s.dur * fpsInt));
const starts = []; { let acc = 0; for (const n of shotFrames) { starts.push(acc); acc += n; } }
const TOTAL_FRAMES = starts[starts.length - 1] + shotFrames[shotFrames.length - 1];
const shotAt = (f) => { let i = SHOTS.length - 1; while (i > 0 && f < starts[i]) i--; return i; };

/* ------------------------------------------------------------------ browser plumbing */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const work = join(here, '..', '.work'); mkdirSync(work, { recursive: true });
const prof = mkdtempSync(join(work, 'edge-film-'));
const port = 9300 + Math.floor(Math.random() * 300);
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const proc = spawn(edge, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio',
  '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--js-flags=--max-old-space-size=4096', 'about:blank',
], { stdio: 'ignore', env: { ...process.env, TEMP: work, TMP: work } });
let ws, mid = 0; const pend = new Map(); const logs = [];
const send = (method, params = {}, timeout = 120000) => new Promise((res, rej) => {
  const id = ++mid;
  const timer = setTimeout(() => { if (pend.has(id)) { pend.delete(id); rej(new Error('timeout ' + method)); } }, timeout);
  pend.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
  try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(timer); pend.delete(id); rej(e); }
});

async function main() {
  let tgt;
  for (let i = 0; i < 80 && !tgt; i++) {
    try { tgt = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page'); } catch {}
    await sleep(350);
  }
  if (!tgt) throw new Error('no devtools target');
  ws = new WebSocket(tgt.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:8792/index.html?movie=1&ui=0&rotate=0&r=${Date.now()}` });
  const t0 = Date.now(); let ready = false;
  while (Date.now() - t0 < 180000) {
    await sleep(1000);
    let v;
    try {
      const r = await send('Runtime.evaluate', { expression: `JSON.stringify({r:!!window.__READY__, e: window.__ERROR__||window.__WINDMILL_ERROR__||null, w:!!window.__WINDMILL_READY__})`, returnByValue: true }, 15000);
      v = JSON.parse(r.result.value);
    } catch { continue; }
    if (v.e) throw new Error('page error: ' + v.e);
    if (v.r && v.w) { ready = true; break; }
  }
  if (!ready) throw new Error('page not ready');
  await send('Runtime.evaluate', { expression: `document.body.classList.add('ready'); const L=document.getElementById('loader'); if(L) L.style.display='none';`, returnByValue: true }, 10000);
  await sleep(600);

  const filmSrc = `(() => {
    const shots = ${JSON.stringify(SHOTS)};
    const C = window.__cathedral;
    const F = { shots, cur: -1, cloudBase: 0, rotor: null };
    F.apply = (i) => {
      const c = C, S = shots[i];
      c.movie.apply(S.t);
      if (S.nightT !== undefined) c.applyEnvironment(S.nightT);
      const u = c.skyUniforms;
      if (S.sky) {
        for (const k of ['cTop','cHorizon','cBottom','sunColor','cloudCol','cloudShade']) if (S.sky[k]) u[k].value.set(S.sky[k]);
        for (const k of ['sunGlow','sunSize','sunPower','cloudAmt','uTime','uStorm','uFlash']) if (S.sky[k] !== undefined) u[k].value = S.sky[k];
      }
      if (S.sun) {
        c.sun.position.set(S.sun.pos[0], S.sun.pos[1], S.sun.pos[2]);
        if (S.sun.color) c.sun.color.set(S.sun.color);
        if (S.sun.intensity !== undefined) c.sun.intensity = S.sun.intensity;
        u.sunDir.value.copy(c.sun.position).sub(c.sun.target.position).normalize();
        c.renderer.shadowMap.needsUpdate = true;
      }
      if (S.fog) { if (S.fog.color) c.scene.fog.color.set(S.fog.color); if (S.fog.near !== undefined) c.scene.fog.near = S.fog.near; if (S.fog.far !== undefined) c.scene.fog.far = S.fog.far; }
      if (S.hemi) { if (S.hemi.sky) c.hemi.color.set(S.hemi.sky); if (S.hemi.ground) c.hemi.groundColor.set(S.hemi.ground); if (S.hemi.intensity !== undefined) c.hemi.intensity = S.hemi.intensity; }
      if (S.grade) {
        const g = c.gradePass.uniforms;
        if (S.grade.sat !== undefined) g.uSaturation.value = S.grade.sat;
        if (S.grade.contrast !== undefined) g.uContrast.value = S.grade.contrast;
        if (S.grade.warm !== undefined) g.uWarm.value = S.grade.warm;
        if (S.grade.vignette !== undefined) g.uVignette.value = S.grade.vignette;
      }
      if (S.exposure !== undefined) c.renderer.toneMappingExposure = S.exposure;
      if (S.bloom) { if (S.bloom.strength !== undefined) c.bloom.strength = S.bloom.strength; if (S.bloom.threshold !== undefined) c.bloom.threshold = S.bloom.threshold; }
      if (c.weather.setReflection) c.weather.setReflection(S.reflect === 'fountain' ? 'fountain' : (S.reflect === 'river' ? 'river' : 0));
      if (c.weather.setReflectionSize) c.weather.setReflectionSize(c.renderer.domElement.width, c.renderer.domElement.height);
      F.cloudBase = (S.sky && S.sky.uTime !== undefined) ? S.sky.uTime : c.skyUniforms.uTime.value;
      F.rotor = c.getWindmillRotor ? c.getWindmillRotor() : null;
      if (c.town && c.town.birdsMesh) c.town.birdsMesh.visible = false;
      F.cur = i;
    };
    F.frame = (i, p, gt, dt) => {
      const c = C, S = shots[i];
      if (F.cur !== i) F.apply(i);
      const e = p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p);
      const cm = S.cam;
      c.camera.position.set(cm.p0[0] + (cm.p1[0] - cm.p0[0]) * e, cm.p0[1] + (cm.p1[1] - cm.p0[1]) * e, cm.p0[2] + (cm.p1[2] - cm.p0[2]) * e);
      c.camera.fov = cm.f0 + (cm.f1 - cm.f0) * e; c.camera.updateProjectionMatrix();
      c.camera.lookAt(cm.t0[0] + (cm.t1[0] - cm.t0[0]) * e, cm.t0[1] + (cm.t1[1] - cm.t0[1]) * e, cm.t0[2] + (cm.t1[2] - cm.t0[2]) * e);
      c.camera.updateMatrixWorld(true);
      if (F.rotor) F.rotor.rotateZ(0.55 * (dt || 0));
      if (c.weather.setTimeUniforms) c.weather.setTimeUniforms(gt);
      if (c.weather.setCamUniforms) c.weather.setCamUniforms(c.camera.position);
      if (c.weather.riverUni) c.weather.riverUni.uTime.value = gt * 0.85 + 5.0;
      c.skyUniforms.uTime.value = F.cloudBase + gt * 0.02;
      if (c.town && c.town.update) c.town.update(gt, dt || 0);
      if (S.reflect) c.weather.captureReflection();
      c.composer.render();
      return c.renderer.domElement.toDataURL('image/jpeg', 0.93);
    };
    window.__film = F;
    return true;
  })()`;
  const ins = await send('Runtime.evaluate', { expression: filmSrc, returnByValue: true }, 30000);
  if (ins.exceptionDetails) throw new Error('install failed: ' + JSON.stringify(ins.exceptionDetails).slice(0, 300));
  console.log('film installed; shots', SHOTS.length, 'frames', TOTAL_FRAMES, 'size', W + 'x' + H, 'renderer', (await send('Runtime.evaluate', { expression: `(() => { const g = window.__cathedral.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()`, returnByValue: true })).result.value);

  // timeline json for post
  try {
    const tl = { fps: fpsInt, total: TOTAL_FRAMES, width: W, height: H, shots: SHOTS.map((s, i) => ({ id: s.id, start: starts[i] / fpsInt, dur: shotFrames[i] / fpsInt, caption: s.caption || '' })) };
    const tlPath = join(here, '..', 'movie_short', 'short_timeline.json');
    mkdirSync(dirname(tlPath), { recursive: true });
    writeFileSync(tlPath, JSON.stringify(tl, null, 1));
  } catch (e) { console.log('timeline write fail', e); }

  const renderOne = async (i, p, gt, dt) => {
    const r = await send('Runtime.evaluate', { expression: `window.__film.frame(${i}, ${p}, ${gt}, ${dt})`, returnByValue: true }, 180000);
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300));
    const url = r.result?.value || '';
    if (!url.startsWith('data:image/jpeg')) throw new Error('bad frame: ' + String(url).slice(0, 120));
    return Buffer.from(url.slice(23), 'base64');
  };

  if (mode === 'stills') {
    const only = (arg('shots', '') || '').split(',').filter(Boolean);
    for (let i = 0; i < SHOTS.length; i++) {
      const s = SHOTS[i]; if (only.length && !only.includes(s.id)) continue;
      const t1 = Date.now();
      const mid = starts[i] + shotFrames[i] * 0.5;
      try {
        const buf = await renderOne(i, 0.5, mid / fpsInt, 0);
        writeFileSync(join(outDir, s.id + '.jpg'), buf);
        console.log('still', s.id, ((Date.now() - t1) / 1000).toFixed(1) + 's', (buf.length / 1024 | 0) + 'KB');
      } catch (e) { console.log('ERR still', s.id, String(e).slice(0, 200)); }
    }
  } else {
    const FORCE = has('force');
    const FROM = Number(arg('from', 0)), TO = Number(arg('to', TOTAL_FRAMES - 1)), STEP = Number(arg('step', 1));
    let done = 0, skipped = 0, errs = 0; const tStart = Date.now(); let tWork = 0;
    for (let f = FROM; f <= TO; f += STEP) {
      const fp = join(outDir, 'f_' + String(f).padStart(5, '0') + '.jpg');
      if (!FORCE && existsSync(fp)) { try { if (statSync(fp).size > 5000) { skipped++; continue; } } catch {} }
      const i = shotAt(f), s = SHOTS[i];
      const p = Math.min(0.999, Math.max(0, (f - starts[i]) / shotFrames[i]));
      const gt = f / fpsInt, dt = 1 / fpsInt;
      const t1 = Date.now();
      try {
        const buf = await renderOne(i, p, gt, dt);
        writeFileSync(fp, buf);
        done++; tWork += (Date.now() - t1) / 1000;
        if (done === 1 || done % 20 === 0) console.log(`f=${f} shot=${s.id} p=${p.toFixed(2)} ${((Date.now() - t1) / 1000).toFixed(2)}s avg=${(tWork / done).toFixed(2)}s done=${done} skip=${skipped} elapsed=${((Date.now() - tStart) / 60000).toFixed(1)}min`);
      } catch (e) {
        errs++; console.log('ERR frame', f, String(e).slice(0, 200));
        if (errs >= 6) { console.log('too many errors, stopping'); break; }
        await sleep(800);
      }
    }
    console.log(`DONE done=${done} skipped=${skipped} errs=${errs} elapsed=${((Date.now() - tStart) / 60000).toFixed(1)}min`);
  }
  if (logs.length) console.log('LOGS', logs.slice(0, 6).join('\n'));
}
main().catch((e) => console.log('FAIL', String(e))).finally(async () => {
  try { ws?.close(); } catch {}
  await sleep(300); try { proc.kill(); } catch {}
  await sleep(500); try { rmSync(prof, { recursive: true, force: true }); } catch {}
  process.exit(0);
});
