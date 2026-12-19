import { chromium } from 'playwright';
import path from 'node:path';

const args = process.argv.slice(2);
const out = args[0] || '/workspace/renders/test.png';
const query = args[1] || 'rotate=0';
const view = args[2] || 'hero';
const mode = args[3] || 'day';
const ui = args[4] || '1';

const browser = await chromium.launch({
  headless: false,
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--window-size=1620,1040', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto(`file:///workspace/index.html?${query}&view=${view}&mode=${mode}&ui=${ui}`, { waitUntil: 'load' });
try {
  await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
} catch (e) { logs.push('TIMEOUT waiting ready'); }
const info = await page.evaluate(() => ({
  err: window.__ERROR__ || null,
  ready: !!window.__READY__,
  stats: window.__cathedral?.stats || null,
  gl: window.__cathedral?.renderer?.getContext()?.getParameter(0x1F01) || null,
}));
console.log(JSON.stringify(info, null, 2));
if (logs.length) console.log('LOGS:\n' + logs.slice(0, 40).join('\n'));
if (info.ready) {
  await page.evaluate(() => { window.__cathedral.setAutoRotate(false); });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: out });
  console.log('saved', out);
}
await browser.close();
