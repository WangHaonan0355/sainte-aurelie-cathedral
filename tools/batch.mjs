import { chromium } from 'playwright';

// usage: node tools/batch.mjs <outDir> [filter]
const outDir = process.argv[2] || '/workspace/renders';
const filter = process.argv[3] || '';
const W = Number(process.env.W || 1600), H = Number(process.env.H || 1000);

const jobs = [
  { name: 'front_day', view: 'front', night: false, ui: true },
  { name: 'hero_day', view: 'hero', night: false, ui: true },
  { name: 'hero_clean', view: 'hero', night: false, ui: false },
  { name: 'aerial_day', view: 'aerial', night: false, ui: false },
  { name: 'rose_day', view: 'rose', night: false, ui: false },
  { name: 'flank_day', view: 'flank', night: false, ui: false },
  { name: 'apse_day', view: 'apse', night: false, ui: false },
  { name: 'nave_day', view: 'nave', night: false, ui: false },
  { name: 'nave_ui', view: 'nave', night: false, ui: true },
  { name: 'hero_night', view: 'hero', night: true, ui: true },
  { name: 'front_night', view: 'front', night: true, ui: false },
  { name: 'hero_wire', view: 'hero', night: false, ui: false, wire: true },
  { name: 'nave_night', view: 'nave', night: true, ui: false },
].filter(j => !filter || filter.split(',').some(f => j.name.includes(f)));

const browser = await chromium.launch({
  headless: false,
  executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', `--window-size=${W + 20},${H + 40}`, '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180000);
const logs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
try {
  await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
} catch (e) { logs.push('TIMEOUT waiting ready'); }
const info = await page.evaluate(() => ({ err: window.__ERROR__ || null, ready: !!window.__READY__, stats: window.__cathedral?.stats || null }));
console.log(JSON.stringify(info));
if (info.ready) {
  await page.waitForTimeout(3000);
  for (const j of jobs) {
    await page.evaluate(({ j }) => {
      const C = window.__cathedral;
      C.setAutoRotate(false);
      C.setWireframe(!!j.wire);
      C.goToView(j.view, true);
      if (!j.wire) C.setNightT(j.night ? 1 : 0);
      else { C.state.night = false; C.state.nightT = 0; }
      document.body.classList.toggle('no-ui', !j.ui);
    }, { j });
    await page.evaluate(() => document.body.classList.add('ready'));
    if (!j.wire) { await page.waitForTimeout(j.night ? 1400 : 600); }
    const p = `${outDir}/${j.name}.png`;
    await page.screenshot({ path: p });
    console.log('saved', p);
  }
}
if (logs.length) console.log('LOGS:\n' + logs.slice(0, 30).join('\n'));
await browser.close();
