// Headless runtime check + optional screenshot via CDP (Edge/Chrome, Node 22 built-ins only).
// usage: node tools/check.mjs <url> [outPng] [waitMs] [width] [height]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:8792/index.html?view=hero&ui=0';
const out = process.argv[3] || '';
const waitMs = Number(process.argv[4] || 60000);
const W = Number(process.argv[5] || 1280), H = Number(process.argv[6] || 720);
const port = 9300 + Math.floor(Math.random() * 300);
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const prof = mkdtempSync(path.join(tmpdir(), 'cath-cdp-'));
const args = [
  '--headless=new', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, `--window-size=${W},${H}`, '--hide-scrollbars', '--mute-audio',
  '--enable-unsafe-swiftshader', 'about:blank',
];
const proc = spawn(edge, args, { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, msgId = 0; const pending = new Map(); const logs = [];
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId; pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function main() {
  let target;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find(t => t.type === 'page');
      if (target) break;
    } catch { /* retry */ }
    await sleep(500);
  }
  if (!target) throw new Error('no devtools target');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(m.params.type.toUpperCase() + ': ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 400));
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  const t0 = Date.now(); let state = null;
  while (Date.now() - t0 < waitMs) {
    await sleep(1200);
    try {
      const r = await send('Runtime.evaluate', { expression: `JSON.stringify({ready:!!window.__READY__ && (!!window.__WINDMILL_READY__ || !!window.__WINDMILL_ERROR__), error:window.__ERROR__||window.__WINDMILL_ERROR__||null, has:!!window.__cathedral, msg:(document.getElementById('load-msg')||{}).textContent||''})`, returnByValue: true });
      if (r.result?.value) {
        state = JSON.parse(r.result.value);
        if (state.error || state.ready) break;
      }
    } catch (e) { /* navigation in progress */ }
  }
  const info = await send('Runtime.evaluate', { expression: `(() => { try { const c = window.__cathedral; if (!c) return JSON.stringify({state: ${JSON.stringify(state)}, info:'no __cathedral'}); const r = c.getWindmillRotor ? c.getWindmillRotor() : null; return JSON.stringify({ state: ${JSON.stringify(state)}, stats: c.stats, views: Object.keys(c.VIEWS), lm: c.district ? c.district.landmarks.map(l=>l.name) : null, rotor: r ? r.quaternion.toArray().map(v=>+v.toFixed(4)) : null, gl: c.renderer.info.render }); } catch(e) { return JSON.stringify({err:String(e)}); } })()`, returnByValue: true });
  console.log('RESULT', info.result?.value);
  if (out) {
    try {
      // let the loading veil fade out and one or two frames render
      await sleep(3200);
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log('SHOT', out);
      const r2 = await send('Runtime.evaluate', { expression: `(() => { const c = window.__cathedral; const r = c && c.getWindmillRotor ? c.getWindmillRotor() : null; return r ? JSON.stringify(r.quaternion.toArray().map(v=>+v.toFixed(4))) : 'null'; })()`, returnByValue: true });
      console.log('ROTOR_AFTER', r2.result?.value);
    } catch (e) { console.log('shot failed', String(e)); }
  }
  if (logs.length) console.log('LOGS:\n' + logs.slice(0, 25).join('\n'));
  console.log('ELAPSED', ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
main().catch(e => { console.log('CHECK FAILED', String(e)); if (logs.length) console.log(logs.slice(0, 10).join('\n')); }).finally(async () => {
  try { ws?.close(); } catch {}
  await sleep(200);
  try { proc.kill(); } catch {}
  await sleep(300);
  process.exit(0);
});
