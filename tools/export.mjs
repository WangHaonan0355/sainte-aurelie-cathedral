import { chromium } from 'playwright';
import fs from 'node:fs';

const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--window-size=1620,1040'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', e => console.log('ERR', e.message));
page.on('console', m => { if (m.type() === 'error') console.log('[console]', m.text()); });
const t0 = Date.now();
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
const t1 = Date.now();
const b64 = await page.evaluate(async () => {
  try { return await window.__cathedral.exportGLBBase64(); }
  catch (e) { return 'ERR:' + (e && e.stack || e); }
});
const t2 = Date.now();
if (b64.startsWith('ERR:')) { console.log(b64); }
else {
  const buf = Buffer.from(b64, 'base64');
  fs.writeFileSync('/workspace/Cathedrale_Sainte-Aurelie.glb', buf);
  console.log('glb bytes', buf.length, '=', (buf.length / 1048576).toFixed(2), 'MB', 'boot', t1 - t0, 'ms', 'export', t2 - t1, 'ms');
  console.log('magic', buf.subarray(0, 4).toString('ascii'), 'version', buf.readUInt32LE(4));
}
await browser.close();
