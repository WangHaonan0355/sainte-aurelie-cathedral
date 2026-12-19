import { chromium } from 'playwright';

const outDir = '/workspace/renders';
const prefix = process.argv[2] || 'x';
const filter = process.argv[3] || '';

const shots = [
  // name, pos, target, fov, night
  { name: 'low', pos: [46, 9, 86], tgt: [0, 36, 18], fov: 42 },
  { name: 'portal', pos: [0, 10.5, 60], tgt: [0, 9.5, 40], fov: 30 },
  { name: 'kings', pos: [0, 12.3, 52], tgt: [0, 12.1, 40], fov: 26 },
  { name: 'belfry', pos: [24, 54, 78], tgt: [11, 55, 36], fov: 28 },
  { name: 'spire', pos: [-32, 62, 64], tgt: [-12, 67, 36], fov: 30 },
  { name: 'flankclose', pos: [40, 17, 12], tgt: [10, 20, 4], fov: 34 },
  { name: 'altar', pos: [0, 3.2, -12], tgt: [0, 8.5, -33.5], fov: 50 },
  { name: 'vault', pos: [0.5, 10, 10], tgt: [0, 29, -14], fov: 56 },
  { name: 'crossing', pos: [0.5, 2.6, 4], tgt: [0, 20, -10], fov: 62 },
  { name: 'n_portal', pos: [0, 10.5, 62], tgt: [0, 10, 40], fov: 32, night: true },
  { name: 'n_rose', pos: [0, 24.6, 69], tgt: [0, 22.2, 40], fov: 32, night: true },
  { name: 'n_flank', pos: [52, 22, 40], tgt: [10, 20, 0], fov: 36, night: true },
  { name: 'n_altar', pos: [0, 3.2, -12], tgt: [0, 8.5, -33.5], fov: 50, night: true },
  { name: 'n_vault', pos: [0.5, 10, 10], tgt: [0, 29, -14], fov: 56, night: true },
];

const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--window-size=1620,1040', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(150000);
const logs = [];
page.on('pageerror', e => logs.push('ERR ' + e.message));
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
const ok = await page.evaluate(() => !!window.__READY__);
if (!ok) { console.log('not ready', logs); await browser.close(); process.exit(1); }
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
  await page.screenshot({ path: p, timeout: 150000 });
  console.log('saved', p);
}
if (logs.length) console.log(logs.join('\n'));
await browser.close();
