// Render cinematic wallpapers from the live scene (headless Edge + CDP).
// usage: node tools/wallpapers.mjs <width> <height> <outDir> [id,id,...]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const W = Number(process.argv[2] || 1280), H = Number(process.argv[3] || 720);
const outDir = resolve(process.argv[4] || join(here, '..', 'wallpapers'));
const only = (process.argv[5] || '').split(',').filter(Boolean);
mkdirSync(outDir, { recursive: true });
const work = join(here, '..', '.work'); mkdirSync(work, { recursive: true });
const prof = mkdtempSync(join(work, 'edge-wall-'));
const port = 9300 + Math.floor(Math.random() * 300);
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const proc = spawn(edge, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio',
  '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--js-flags=--max-old-space-size=4096', 'about:blank',
], { stdio: 'ignore', env: { ...process.env, TEMP: work, TMP: work } });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, mid = 0; const pend = new Map(); const logs = [];
const send = (method, params = {}, timeout = 90000) => new Promise((res, rej) => {
  const id = ++mid;
  const timer = setTimeout(() => { if (pend.has(id)) { pend.delete(id); rej(new Error('timeout ' + method)); } }, timeout);
  pend.set(id, { res: (v) => { clearTimeout(timer); res(v); }, rej: (e) => { clearTimeout(timer); rej(e); } });
  try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { clearTimeout(timer); pend.delete(id); rej(e); }
});

// t in movie timeline (0..111).  pos/target/fov override the movie camera when given.
const SHOTS = [
  { id: 'golden_city',        title: '金色圣城',      t: 5.2, reflect: 0 },
  { id: 'golden_city_fix',    title: '金色圣城·补',   t: 5.0, pos: [106.7, 77.1, 173], target: [0, 20.2, 25.8], fov: 39.5, reflect: 0 },
  { id: 'river_gold',         title: '河上流金',      t: 44.5 },
  { id: 'river_gold_b',       title: '河上流金·二',   t: 46.4 },
  { id: 'river_cathedral',    title: '河望大教堂',    t: 5.0, pos: [30, 2.6, 157], target: [0, 24, 30], fov: 36, reflect: 'river' },
  { id: 'river_moon',         title: '月夜静河',      t: 91.2 },
  { id: 'storm_facade',       title: '雷雨将暮',      t: 54.80 },
  { id: 'storm_flash',        title: '雷雨·闪',       t: 54.77 },
  { id: 'day_rain',           title: '白昼骤雨',      t: 34.6 },
  { id: 'snow_plaza',         title: '初雪广场',      t: 74.2 },
  { id: 'dawn_snow',          title: '雪后晨光',      t: 105.5 },
  { id: 'nave_candles',       title: '中殿烛光',      t: 82.2 },
  { id: 'fountain_gold',      title: '金池倒影',      t: 5.0, pos: [22, 7.5, 98], target: [0, 12, 50], fov: 40, reflect: 'fountain' },
  { id: 'fountain_orbit',     title: '金池倒影',      t: 23.0 },
  { id: 'belfry_gold',        title: '钟楼暮色',      t: 5.0, pos: [16, 3.4, 314], target: [-2, 30, 378], fov: 52, reflect: 0 },
  { id: 'windmill_gold',      title: '丘上风车',      t: 5.0, pos: [98, 19, 403], target: [131, 17, 437], fov: 38, reflect: 0 },
  { id: 'abbey_gold',         title: '修道院晨祷',    t: 5.0, pos: [4, 24, 372], target: [74, 12, 334], fov: 44, reflect: 0 },
  { id: 'quarter_aerial',     title: '黄金新城',      t: 5.0, pos: [84, 104, 252], target: [-4, 10, 338], fov: 40, reflect: 0 },
  { id: 'mill_river',         title: '水车磨坊·河',   t: 5.0, pos: [86, 6.0, 144], target: [116, 7.0, 130], fov: 44, reflect: 'river' },

  // ---------- v4.3: sunset & colourful-cloud series, using the five user-picked camera angles ----------
  { id: 'ss_belfry_A', title: '钟楼·金橙晚霞', t: 5.0, pos: [62, 26, 272], target: [0, 35, 380], fov: 42, reflect: 0,
    sky: { cTop: '#353a78', cHorizon: '#ff9a5c', cBottom: '#8a5a48', sunColor: '#ffb46e', cloudCol: '#ffe4d0', cloudShade: '#3e2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 6.0, sunGlow: 30, sunSize: 0.0009, sunPower: 0.78 },
    sun: { pos: [-240, 62, 58], color: '#ffb070', intensity: 4.4 },
    hemi: { sky: '#e6b48a', ground: '#5a4a55', intensity: 0.50 }, fog: { color: '#e7a879', near: 180, far: 760 },
    grade: { sat: 1.08, contrast: 1.12, warm: 0.9, vignette: 0.36 }, exposure: 1.08, bloom: { strength: 0.22, threshold: 0.85 } },
  { id: 'ss_belfry_B', title: '钟楼·玫紫火烧云', t: 5.0, pos: [62, 26, 272], target: [0, 35, 380], fov: 42, reflect: 0,
    sky: { cTop: '#2a2862', cHorizon: '#ff786c', cBottom: '#7a4b5c', sunColor: '#ff9a76', cloudCol: '#ffe0d6', cloudShade: '#3a2c70', cloudAmt: 1.0, uStorm: 0.30, uTime: 11.5, sunGlow: 36, sunSize: 0.0010, sunPower: 0.72 },
    sun: { pos: [-228, 54, 10], color: '#ff9b6a', intensity: 3.9 },
    hemi: { sky: '#c89ab0', ground: '#4a3a55', intensity: 0.47 }, fog: { color: '#dd8e97', near: 190, far: 780 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.85, vignette: 0.40 }, exposure: 1.05, bloom: { strength: 0.27, threshold: 0.83 } },
  { id: 'ss_city_A', title: '新城·金橙晚霞', t: 5.0, pos: [96, 58, 236], target: [-4, 26, 336], fov: 40, reflect: 0,
    sky: { cTop: '#343a78', cHorizon: '#ff9c60', cBottom: '#8a5a4c', sunColor: '#ffb46e', cloudCol: '#ffe4d0', cloudShade: '#3e2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 4.2, sunGlow: 32, sunSize: 0.0009, sunPower: 0.80 },
    sun: { pos: [-236, 60, 40], color: '#ffb170', intensity: 4.4 },
    hemi: { sky: '#e4b28a', ground: '#5a4a50', intensity: 0.50 }, fog: { color: '#e3a67c', near: 200, far: 820 },
    grade: { sat: 1.08, contrast: 1.12, warm: 0.9, vignette: 0.34 }, exposure: 1.06, bloom: { strength: 0.22, threshold: 0.85 } },
  { id: 'ss_city_B', title: '新城·蓝紫粉云', t: 5.0, pos: [104, 66, 230], target: [-6, 30, 334], fov: 40, reflect: 0,
    sky: { cTop: '#22265e', cHorizon: '#f77e8c', cBottom: '#68465e', sunColor: '#ffa07e', cloudCol: '#ffd6dc', cloudShade: '#34306e', cloudAmt: 1.0, uStorm: 0.30, uTime: 14.3, sunGlow: 34, sunSize: 0.0010, sunPower: 0.72 },
    sun: { pos: [-238, 58, 22], color: '#ff9170', intensity: 3.8 },
    hemi: { sky: '#ba94b2', ground: '#41364e', intensity: 0.46 }, fog: { color: '#cf89a0', near: 210, far: 840 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.8, vignette: 0.40 }, exposure: 1.00, bloom: { strength: 0.12, threshold: 0.93 } },
  { id: 'ss_hero_A', title: '大教堂全景·金橙晚霞', t: 5.0, pos: [98, 53, 130], target: [-2, 40, -3], fov: 35, reflect: 0,
    sky: { cTop: '#343a78', cHorizon: '#ff9e5c', cBottom: '#8b5a4c', sunColor: '#ffb770', cloudCol: '#ffe6d4', cloudShade: '#3e2e76', cloudAmt: 1.0, uStorm: 0.28, uTime: 7.6, sunGlow: 30, sunSize: 0.0009, sunPower: 0.78 },
    sun: { pos: [-238, 66, 52], color: '#ffb574', intensity: 4.6 },
    hemi: { sky: '#e8b68d', ground: '#5c4a54', intensity: 0.50 }, fog: { color: '#e8aa7f', near: 190, far: 780 },
    grade: { sat: 1.08, contrast: 1.13, warm: 0.9, vignette: 0.36 }, exposure: 1.07, bloom: { strength: 0.22, threshold: 0.85 } },
  { id: 'ss_hero_B', title: '大教堂全景·逆光火烧云', t: 5.0, pos: [98, 53, 130], target: [-2, 40, -3], fov: 35, reflect: 0,
    sky: { cTop: '#26265e', cHorizon: '#ff7c4c', cBottom: '#7a4e50', sunColor: '#ffad6c', cloudCol: '#ffe2d4', cloudShade: '#382c6e', cloudAmt: 1.0, uStorm: 0.30, uTime: 12.8, sunGlow: 40, sunSize: 0.0011, sunPower: 0.88 },
    sun: { pos: [-206, 58, -122], color: '#ffa268', intensity: 4.0 },
    hemi: { sky: '#cf9faf', ground: '#463a55', intensity: 0.46 }, fog: { color: '#dc958e', near: 200, far: 800 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.85, vignette: 0.40 }, exposure: 1.05, bloom: { strength: 0.30, threshold: 0.82 } },
  { id: 'ss_apse_A', title: '后殿·蓝调粉云', t: 5.0, pos: [-52, 36, -86], target: [0, 32, -24], fov: 35, reflect: 0, nightT: 0.26,
    sky: { cTop: '#1a2152', cHorizon: '#ff8a7a', cBottom: '#5c4458', sunColor: '#ffb58a', cloudCol: '#ffd2da', cloudShade: '#33306e', cloudAmt: 1.0, uStorm: 0.28, uTime: 9.4, sunGlow: 32, sunSize: 0.0010, sunPower: 0.72 },
    sun: { pos: [64, 46, 232], color: '#ffac84', intensity: 3.3 },
    hemi: { sky: '#6f6aa8', ground: '#2a2438', intensity: 0.36 }, fog: { color: '#5c5a8a', near: 200, far: 760 },
    grade: { sat: 1.10, contrast: 1.08, warm: 0.6, vignette: 0.40 }, exposure: 1.14, bloom: { strength: 0.34, threshold: 0.80 } },
  { id: 'ss_apse_B', title: '后殿·紫霞暮色', t: 5.0, pos: [-52, 36, -86], target: [0, 32, -24], fov: 35, reflect: 0, nightT: 0.36,
    sky: { cTop: '#141a46', cHorizon: '#f47a8c', cBottom: '#563e58', sunColor: '#ffae90', cloudCol: '#ffc4d2', cloudShade: '#2e2c6a', cloudAmt: 1.0, uStorm: 0.30, uTime: 3.6, sunGlow: 34, sunSize: 0.0010, sunPower: 0.75 },
    sun: { pos: [-18, 42, 240], color: '#ffa184', intensity: 2.9 },
    hemi: { sky: '#67629e', ground: '#272234', intensity: 0.34 }, fog: { color: '#575380', near: 200, far: 760 },
    grade: { sat: 1.10, contrast: 1.08, warm: 0.55, vignette: 0.42 }, exposure: 1.16, bloom: { strength: 0.36, threshold: 0.80 } },
  { id: 'ss_flank_A', title: '飞扶壁·逆光金霞', t: 5.0, pos: [66, 20, 24], target: [8, 28, -1], fov: 38, reflect: 0,
    sky: { cTop: '#2e2a66', cHorizon: '#ff8a58', cBottom: '#7c5250', sunColor: '#ffb06a', cloudCol: '#ffe0cc', cloudShade: '#3a2e74', cloudAmt: 1.0, uStorm: 0.28, uTime: 8.8, sunGlow: 42, sunSize: 0.0012, sunPower: 0.88 },
    sun: { pos: [-232, 60, 2], color: '#ffa565', intensity: 4.3 },
    hemi: { sky: '#d7a2ae', ground: '#4a3a52', intensity: 0.47 }, fog: { color: '#e49a86', near: 180, far: 760 },
    grade: { sat: 1.12, contrast: 1.13, warm: 0.88, vignette: 0.38 }, exposure: 1.05, bloom: { strength: 0.28, threshold: 0.83 } },
  { id: 'ss_flank_B', title: '飞扶壁·粉紫晚霞', t: 5.0, pos: [60, 22, 22], target: [8, 30, -1], fov: 36, reflect: 0, noBirds: true,
    sky: { cTop: '#28265e', cHorizon: '#fb7e78', cBottom: '#74485a', sunColor: '#ffa57c', cloudCol: '#ffd6d4', cloudShade: '#362e70', cloudAmt: 1.0, uStorm: 0.30, uTime: 13.6, sunGlow: 38, sunSize: 0.0011, sunPower: 0.82 },
    sun: { pos: [-222, 52, 36], color: '#ff9a6c', intensity: 4.0 },
    hemi: { sky: '#c393b0', ground: '#41364e', intensity: 0.45 }, fog: { color: '#d48f9c', near: 190, far: 780 },
    grade: { sat: 1.12, contrast: 1.12, warm: 0.82, vignette: 0.40 }, exposure: 1.05, bloom: { strength: 0.29, threshold: 0.82 } },

];

const PAGE = 'http://127.0.0.1:8792/index.html?movie=1&ui=0&rotate=0';
async function waitReady(maxMs = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    await sleep(1000);
    let v;
    try {
      const r = await send('Runtime.evaluate', { expression: `JSON.stringify({r:!!window.__READY__, e: window.__ERROR__||window.__WINDMILL_ERROR__||null, w: !!window.__WINDMILL_READY__})`, returnByValue: true }, 15000);
      v = JSON.parse(r.result.value);
    } catch { continue; }
    if (v.e) throw new Error('page error: ' + v.e);
    if (v.r && v.w) return true;
  }
  throw new Error('page not ready');
}
async function navigateFresh(seq) {
  await send('Page.navigate', { url: PAGE + '&r=' + Date.now() + '_' + seq });
  const ok = await waitReady();
  try {
    await send('Runtime.evaluate', { expression: `document.body.classList.add('ready'); const L=document.getElementById('loader'); if(L){L.style.display='none';} document.querySelectorAll('.toast').forEach(e=>e.remove());`, returnByValue: true }, 10000);
    await sleep(500);
  } catch {}
  return ok;
}

async function main() {
  let t;
  for (let i = 0; i < 60 && !t; i++) {
    try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.type === 'page'); } catch {}
    await sleep(400);
  }
  if (!t) throw new Error('no devtools target');
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  const t0 = Date.now();
  await navigateFresh(0);
  console.log('page ready in', ((Date.now() - t0) / 1000).toFixed(1), 's; renderer', (await send('Runtime.evaluate', { expression: `(() => { const g = window.__cathedral.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()`, returnByValue: true })).result.value);
  let seq = 1;
  for (const s of SHOTS) {
    if (only.length && !only.includes(s.id)) continue;
    const payload = JSON.stringify({ ...s, w: W, h: H });
    const t1 = Date.now();
    let done = false;
    for (let attempt = 0; attempt < 2 && !done; attempt++) {
      try {
        const r = await send('Runtime.evaluate', { expression: `(() => {
          const c = window.__cathedral; const S = ${payload};
          try {
            c.movie.apply(S.t);
            if (S.pos) {
              const V = c.THREE.Vector3;
              c.camera.position.set(S.pos[0], S.pos[1], S.pos[2]);
              c.camera.fov = S.fov || 40; c.camera.updateProjectionMatrix();
              c.camera.lookAt(new V(S.target[0], S.target[1], S.target[2])); c.camera.updateMatrixWorld(true);
            }
            if (S.reflect !== undefined) c.weather.setReflection(S.reflect === 'fountain' ? 'fountain' : (S.reflect === 'river' ? 'river' : 0));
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
            if (S.envInt !== undefined) c.scene.environmentIntensity = S.envInt;
            if (S.noBirds && c.town && c.town.birdsMesh) c.town.birdsMesh.visible = false;
            if (!${process.env.NO_REFL_SCALE === '1' ? 'true' : 'false'} && c.weather.setReflectionSize) c.weather.setReflectionSize(S.w, S.h);
            c.weather.captureReflection();
            c.composer.render();
            return JSON.stringify({ok:true, cam:c.camera.position.toArray().map(v=>+v.toFixed(1)), fov:+c.camera.fov.toFixed(1), refl:c.weather.state.reflection, night:+c.weather.state.night.toFixed(2), rain:+c.weather.state.rain.toFixed(2), exp:+c.renderer.toneMappingExposure.toFixed(2)});
          } catch (e) { return JSON.stringify({ok:false, err:String(e && e.stack || e)}); }
        })()`, returnByValue: true }, 150000);
        const info = r.result?.value || '';
        await sleep(700);
        const shot = await send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: false }, 75000);
        const buf = Buffer.from(shot.data, 'base64');
        writeFileSync(join(outDir, s.id + '.png'), buf);
        console.log(s.id, ((Date.now() - t1) / 1000).toFixed(1) + 's', info.slice(0, 200));
        done = true;
      } catch (e) {
        console.log(s.id, 'attempt', attempt, 'ERROR', String(e).slice(0, 180));
        try { await navigateFresh(seq++); } catch (e2) { console.log('reload failed', String(e2).slice(0, 160)); break; }
      }
    }
  }
  if (logs.length) console.log('LOGS', logs.slice(0, 8).join('\n'));
}
main().catch(e => console.log('FAIL', String(e))).finally(async () => {
  try { ws?.close(); } catch {}
  await sleep(300); try { proc.kill(); } catch {}
  await sleep(600); try { rmSync(prof, { recursive: true, force: true }); } catch {}
  process.exit(0);
});
