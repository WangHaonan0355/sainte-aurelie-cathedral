import { chromium } from 'playwright';

const outDir = '/workspace/renders';
const prefix = process.argv[2] || 's';
const filter = process.argv[3] || '';

const shots = [
  { name: 'overview', pos: [86, 62, 152], tgt: [0, 12, 46], fov: 42 },
  { name: 'top_apse', pos: [0.01, 105, -30], tgt: [0, 0, -30], fov: 28 },
  { name: 'top_front', pos: [0.01, 95, 60], tgt: [0, 0, 60], fov: 34 },
  { name: 'fountain', pos: [9.5, 6.4, 93], tgt: [0, 3.8, 66], fov: 42 },
  { name: 'bridge', pos: [10.5, 8.6, 117], tgt: [-3, 2.6, 150], fov: 46 },
  { name: 'bridge_side', pos: [37, 5.6, 131.6], tgt: [-1, 1.6, 146.5], fov: 48 },
  { name: 'market', pos: [42, 7.5, -8], tgt: [66, 2.4, -4], fov: 44 },
  { name: 'avenue', pos: [0, 5.2, 86], tgt: [0, 6.5, 152], fov: 46 },
  { name: 'aerial2', pos: [104, 82, 116], tgt: [0, 6, 26], fov: 40 },
  { name: 'river_view', pos: [74, 38, 182], tgt: [-2, 12, 96], fov: 40 },
  { name: 'gate', pos: [4, 7, 192], tgt: [0, 11, 240], fov: 42 },
  { name: 'n_fountain', pos: [9.5, 6.4, 93], tgt: [0, 3.8, 66], fov: 42, night: true },
  { name: 'n_avenue', pos: [4, 5.4, 88], tgt: [0, 6.5, 152], fov: 46, night: true },
  { name: 'n_bridge', pos: [10.5, 8.6, 117], tgt: [-3, 2.6, 150], fov: 46, night: true },
];

const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--window-size=1620,1040', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(180000);
const logs = [];
page.on('pageerror', e => logs.push('ERR ' + e.message));
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
const ok = await page.evaluate(() => !!window.__READY__);
if (!ok) { console.log('not ready', logs, await page.evaluate(() => String(window.__ERROR__ || 'no-error'))); await browser.close(); process.exit(1); }
await page.waitForTimeout(3000);
for (const s of shots.filter(s => !filter || filter.split(',').some(f => s.name.includes(f)))) {
  await page.evaluate(({ s }) => {
    const C = window.__cathedral;
    C.setAutoRotate(false); C.setWireframe(false);
    C.controls.maxPolarAngle = Math.PI * 0.86;
    C.setNightT(s.night ? 1 : 0);
    C.goToView('hero', true);
    C.setCameraExact(s.pos, s.tgt, s.fov);
    document.body.classList.add('no-ui', 'ready');
  }, { s });
  await page.waitForTimeout(s.night ? 1300 : 650);
  const p = `${outDir}/${prefix}_${s.name}.png`;
  await page.screenshot({ path: p, timeout: 180000 });
  console.log('saved', p);
}
if (logs.length) console.log(logs.join('\n'));
await browser.close();
