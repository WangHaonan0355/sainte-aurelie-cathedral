import { chromium } from 'playwright';

const outDir = '/workspace/renders';
const prefix = process.argv[2] || 'st';
const filter = process.argv[3] || '';

// fountain statues: base y = GY + 1.42 = 1.08, scale 2.45, r=1.66 around (0,66)
const fy = 1.08;
const ft = (deg) => [Math.sin(deg * Math.PI / 180) * 1.66, 0, 66 + Math.cos(deg * Math.PI / 180) * 1.66];
const fc = (deg, off, d, y) => [Math.sin((deg + off) * Math.PI / 180) * d, y, 66 + Math.cos((deg + off) * Math.PI / 180) * d];

const shots = [
  { name: 'f_saint', pos: fc(45, 36, 4.9, 2.55), tgt: [...ft(45)], fov: 38, ty: 1.38 },
  { name: 'f_angel', pos: fc(135, 36, 4.9, 2.55), tgt: [...ft(135)], fov: 38, ty: 1.38 },
  { name: 'f_bishop', pos: fc(225, 36, 4.9, 2.55), tgt: [...ft(225)], fov: 38, ty: 1.38 },
  { name: 'f_madonna', pos: fc(315, 36, 4.9, 2.55), tgt: [...ft(315)], fov: 38, ty: 1.38 },
  { name: 'f_hsaint', pos: fc(45, 5, 3.2, 3.35), tgt: [...ft(45)], fov: 26, ty: 2.12 },
  { name: 'f_hmadonna', pos: fc(315, -5, 3.2, 3.35), tgt: [...ft(315)], fov: 26, ty: 2.12 },
  { name: 'f_top', pos: [2.0, 8.3, 72.8], tgt: [0, 7.2, 66], fov: 26 },
  { name: 'm_king', pos: [23.9, 5.7, 58.2], tgt: [25, 4.95, 51], fov: 33 },
  { name: 'm_king_h', pos: [26.5, 6.2, 54.9], tgt: [25, 5.95, 51], fov: 24 },
  { name: 'm_bishop', pos: [-23.9, 5.7, 58.2], tgt: [-25, 4.95, 51], fov: 33 },
  { name: 'c_gable', pos: [0.6, 34.0, 46.8], tgt: [0, 32.85, 40.95], fov: 30 },
  { name: 'c_trumeau', pos: [1.5, 2.1, 44.6], tgt: [0, 1.70, 40.5], fov: 28 },
  { name: 'c_tymp', pos: [0.4, 5.5, 46.8], tgt: [0, 5.35, 40.15], fov: 26 },
  { name: 'c_niche', pos: [-3.2, 16.9, 44.6], tgt: [-6.48, 17.1, 40.9], fov: 26 },
];
for (const sh of shots) if (sh.ty !== undefined) sh.tgt[1] = fy + sh.ty;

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
    C.setNightT(0);
    C.goToView('hero', true);
    C.setCameraExact(s.pos, s.tgt, s.fov);
    document.body.classList.add('no-ui', 'ready');
  }, { s });
  await page.waitForTimeout(700);
  const p = `${outDir}/${prefix}_${s.name}.png`;
  await page.screenshot({ path: p, timeout: 180000 });
  console.log('saved', p);
}
if (logs.length) console.log(logs.join('\n'));
await browser.close();
