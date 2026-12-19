// Deterministic frame renderer for the cathedral movie.
// usage: node tools/movie_render.mjs [--from 0] [--to 2711] [--fps 24] [--w 960] [--h 402]
//        [--out /workspace/movie/frames] [--step 1] [--q 0.95] [--force]
// Resumable: existing non-trivial frame files are skipped unless --force.
import { chromium } from 'playwright';
import { writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes('--' + k);
const FPS = Number(arg('fps', 24));
const TOTAL = 113.0;
const W = Number(arg('w', 960)), H = Number(arg('h', 402));
const FROM = Number(arg('from', 0));
const TO = Number(arg('to', arg('to', Math.ceil(TOTAL * FPS) - 1)));
const OUT = arg('out', '/workspace/movie/frames');
const Q = Number(arg('q', 0.95));
const STEP = Number(arg('step', 1));
const FORCE = has('force');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox', '--no-sandbox', `--window-size=${W + 20},${H + 40}`, '--hide-scrollbars',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.setDefaultTimeout(300000);
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto('file:///workspace/index.html?movie=1&rotate=0&ui=0', { waitUntil: 'load' });
try { await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 300000 }); }
catch (e) { console.log('timeout waiting ready'); }
const info = await page.evaluate(() => ({ err: window.__ERROR__ || null, ready: !!window.__READY__, total: window.__cathedral?.movie?.TOTAL }));
console.log('READY', JSON.stringify(info));
if (!info.ready) { await browser.close(); process.exit(1); }
await page.waitForTimeout(600);

const prefix = arg('prefix', 'f');
const pad = (n) => String(n).padStart(5, '0');
const frameList = arg('frames', '') ? arg('frames', '').split(',').map(Number).filter(n => Number.isFinite(n)) : null;
const frames = frameList || (() => { const a = []; for (let f = FROM; f <= TO; f += STEP) a.push(f); return a; })();
let done = 0, errs = 0, skipped = 0;
const tStart = Date.now();
let tWork = 0, nWork = 0;
for (let fi = 0; fi < frames.length; fi++) {
  const f = frames[fi];
  const p = `${OUT}/${prefix}_${pad(f)}.jpg`;
  if (!FORCE && existsSync(p)) { try { if (statSync(p).size > 3000) { skipped++; continue; } } catch (e) { /* re-render */ } }
  const t = f / FPS;
  const t0 = Date.now();
  let r;
  try {
    r = await page.evaluate(([tt, q]) => {
      try {
        const C = window.__cathedral;
        C.movie.renderAt(tt);
        return 'data:image/jpeg;base64,' + C.renderer.domElement.toDataURL('image/jpeg', q).split(',')[1];
      } catch (e) { return 'ERR:' + String(e && e.stack || e).slice(0, 500); }
    }, [t, Q]);
  } catch (e) { r = 'ERR:' + String(e).slice(0, 300); }
  const dt = (Date.now() - t0) / 1000;
  if (r.startsWith('ERR:')) {
    errs++; console.log(`ERR f=${f} t=${t.toFixed(3)} ${r.slice(0, 300)}`);
    if (errs >= 5) { console.log('too many errors, abort'); break; }
    continue;
  }
  writeFileSync(p, Buffer.from(r.slice(22), 'base64'));
  done++; tWork += dt; nWork++;
  if (done === 1 || nWork % 10 === 0 || fi + 1 >= frames.length) {
    const avg = tWork / nWork;
    const rem = frames.length - fi - 1;
    console.log(`f=${f} t=${t.toFixed(2)}s  frame ${dt.toFixed(1)}s  avg ${avg.toFixed(2)}s  done ${done}  skip ${skipped}  eta ${(avg * rem / 60).toFixed(0)}min`);
  }
}
const totalMin = (Date.now() - tStart) / 60000;
console.log(`WORKER_DONE n=${nWork} rendered=${done} skipped=${skipped} errs=${errs} avg=${(tWork / Math.max(1, nWork)).toFixed(2)}s elapsed=${totalMin.toFixed(1)}min`);
await browser.close();
