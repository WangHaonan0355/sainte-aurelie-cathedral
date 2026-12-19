// Export the cathedral GLB from the live page via the in-page exporter (headless Edge + CDP).
// usage: node tools/export_glb.mjs <url> <downloadDir>
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const url = process.argv[2] || 'http://127.0.0.1:8792/index.html?view=hero&ui=0&rotate=0';
const dl = resolve(process.argv[3] || join(here, '..', 'exports'));
const which = process.argv[4] || 'cathedral';
mkdirSync(dl, { recursive: true });
const work = join(here, '..', '.work');
mkdirSync(work, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 300);
const prof = mkdtempSync(join(work, 'edge-exp-'));
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const proc = spawn(edge, [
  '--headless=new', '--no-first-run', '--no-default-browser-check', `--remote-debugging-port=${port}`,
  `--user-data-dir=${prof}`, '--window-size=1280,720', '--mute-audio', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=4096', 'about:blank',
], { stdio: 'ignore', env: { ...process.env, TEMP: work, TMP: work } });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws, mid = 0; const pend = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++mid; pend.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });

async function main() {
  let t;
  for (let i = 0; i < 60 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x => x.type === 'page'); } catch {} await sleep(400); }
  if (!t) throw new Error('no devtools target');
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') console.log('EXC', m.params.exceptionDetails.exception?.description?.slice(0, 300));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.log('PAGE-ERR', m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  };
  await send('Runtime.enable'); await send('Page.enable');
  try { await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl, eventsEnabled: true }); } catch { /* older protocol */ }
  await send('Page.navigate', { url });
  const t0 = Date.now(); let ready = false;
  while (Date.now() - t0 < 90000) {
    await sleep(1000);
    const r = await send('Runtime.evaluate', { expression: `JSON.stringify({r:!!window.__READY__,e:window.__ERROR__||null})`, returnByValue: true });
    try { const v = JSON.parse(r.result.value); if (v.e) { console.log('PAGE ERROR', v.e); return; } if (v.r) { ready = true; break; } } catch {}
  }
  if (!ready) { console.log('page not ready'); return; }
  console.log('page ready in', ((Date.now() - t0) / 1000).toFixed(1), 's; installing sliced FileReader and exporting…');
  // Large Blob reads fail in headless Edge's FileReader (~300 MB); read big blobs in small slices inside the page.
  await send('Runtime.evaluate', { expression: `(() => {
    const Native = window.FileReader;
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    async function readParts(blob) {
      let lastErr;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const CH = 8 * 1024 * 1024;
          const total = new Uint8Array(blob.size);
          let off = 0;
          while (off < blob.size) {
            const end = Math.min(blob.size, off + CH);
            let part, err;
            for (let k = 0; k < 4 && !part; k++) {
              try { part = new Uint8Array(await blob.slice(off, end).arrayBuffer()); }
              catch (e) { err = e; await sleep(120); }
            }
            if (!part) throw err || new Error('slice read failed');
            total.set(part, off); off += part.byteLength;
          }
          return total.buffer;
        } catch (e) { lastErr = e; await sleep(300); }
      }
      throw lastErr;
    }
    window.FileReader = class {
      readAsArrayBuffer(blob) {
        const self = this;
        (blob.size > 32 * 1024 * 1024 ? readParts(blob) : blob.arrayBuffer()).then(b => {
          self.result = b; self.onloadend && self.onloadend();
        }).catch(e => { self.error = e; self.onloadend && self.onloadend(); });
      }
      readAsDataURL(blob) {
        const self = this; const r = new Native();
        r.onloadend = () => { self.result = r.result; self.onloadend && self.onloadend(); };
        r.readAsDataURL(blob);
      }
    };
    return 'fr-patched';
  })()`, returnByValue: true });
  const before = new Set(readdirSync(dl));
  if (which === 'district') await send('Runtime.evaluate', { expression: `window.__cathedral.exportDistrictAndDownload(); 'district-exporting'`, returnByValue: true });
  else await send('Runtime.evaluate', { expression: `document.getElementById('btn-export').click(); 'clicked'`, returnByValue: true });
  for (let i = 0; i < 240; i++) {
    await sleep(1500);
    const names = readdirSync(dl).filter(f => !before.has(f) && f.endsWith('.glb'));
    const crd = readdirSync(dl).filter(f => f.endsWith('.crdownload'));
    if (i % 6 === 0) console.log('…waiting', ((Date.now() - t0) / 1000).toFixed(0) + 's', crd.length ? 'downloading ' + crd.join(',') : '');
    if (names.length) {
      const f = join(dl, names[0]);
      let prev = -1;
      for (let k = 0; k < 40; k++) { await sleep(1500); const sz = statSync(f).size; if (sz > 1000 && sz === prev) break; prev = sz; }
      console.log('EXPORTED', f, (statSync(f).size / 1048576).toFixed(2), 'MiB');
      return;
    }
  }
  console.log('no GLB appeared');
}
main().catch(e => console.log('FAIL', String(e))).finally(async () => { try { ws?.close(); } catch {} await sleep(200); try { proc.kill(); } catch {} process.exit(0); });
