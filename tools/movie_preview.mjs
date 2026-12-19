import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
// usage: node tools/movie_preview.mjs <prefix> <t1,t2,...> [W] [H]
const prefix = process.argv[2] || 'p';
const times = (process.argv[3] || '5').split(',').map(Number);
const W = Number(process.argv[4] || 960), H = Number(process.argv[5] || 402);
const outDir = process.argv[6] || '/workspace/renders';
const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', `--window-size=${W + 20},${H + 40}`, '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.setDefaultTimeout(240000);
page.on('console', m => { if (m.type() === 'error') console.log('[err]', m.text().slice(0, 300)); });
page.on('pageerror', e => console.log('PAGEERR', e.message));
await page.goto('file:///workspace/index.html?movie=1&rotate=0&ui=0', { waitUntil: 'load' });
try {
  await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 240000 });
} catch (e) { console.log('timeout ready'); }
const info = await page.evaluate(() => ({ err: window.__ERROR__ || null, ready: !!window.__READY__, total: window.__cathedral?.movie?.TOTAL }));
console.log(JSON.stringify(info));
if (info.ready) {
  await page.waitForTimeout(800);
  for (const t of times) {
    const t0 = Date.now();
    const r = await page.evaluate((tt) => {
      const C = window.__cathedral;
      try {
        C.movie.renderAt(tt);
        const url = C.renderer.domElement.toDataURL('image/jpeg', 0.93);
        return { url, ms: 0 };
      } catch (e) { return { err: String(e && e.stack || e).slice(0, 600) }; }
    }, t);
    if (r.err) { console.log('ERR at', t, r.err); continue; }
    const buf = Buffer.from(r.url.split(',')[1], 'base64');
    const p = `${outDir}/${prefix}_${String(t).replace('.', '_')}.jpg`;
    writeFileSync(p, buf);
    console.log('saved', p, ((Date.now() - t0) / 1000).toFixed(1) + 's', (buf.length / 1024 | 0) + 'KB');
  }
}
await browser.close();
