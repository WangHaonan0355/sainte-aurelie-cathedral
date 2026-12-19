import { chromium } from 'playwright';

const outDir = '/workspace/renders';
const prefix = process.argv[2] || 'h';
const filter = process.argv[3] || '';
const DEG = Math.PI / 180;

function ringShot(name, R, aDeg, camR, camY, tgtY, fov = 44) {
  const a = aDeg * DEG;
  return {
    name,
    pos: [Math.cos(a) * camR, camY, Math.sin(a) * camR],
    tgt: [Math.cos(a) * R, tgtY, Math.sin(a) * R],
    fov,
  };
}

const shots = [
  ringShot('r0_a58', 94.5, 58, 80.5, 2.2, 4.6, 48),
  ringShot('r0_a50', 94.5, 50.5, 81, 1.8, 4.4, 48),
  ringShot('r0_a145', 94.5, 145, 80, 2.2, 4.6, 48),
  ringShot('r0_a118', 94.5, 118, 81, 2.0, 4.4, 48),
  ringShot('r0_a12', 94.5, 12, 80.5, 2.0, 4.6, 48),
  ringShot('r0_a196', 94.5, 196, 80.5, 2.0, 4.6, 48),
  { name: 'st_left', pos: [8.5, 1.8, 181], tgt: [22, 4.6, 186], fov: 50 },
  { name: 'st_right', pos: [-8.5, 1.8, 196], tgt: [-22, 4.6, 200], fov: 50 },
  { name: 'st_corridor', pos: [0.5, 2.6, 173], tgt: [-2, 5.2, 236], fov: 46 },
  { name: 'est_e', pos: [96, 2.0, 2.0], tgt: [124, 5.0, -2], fov: 56 },
  { name: 'wst_w', pos: [-96, 2.0, -2.0], tgt: [-124, 5.0, 2], fov: 56 },
  { name: 'gate_close', pos: [0, 3.6, 212], tgt: [0, 11, 240], fov: 48 },
  { name: 'gate_q', pos: [-18, 6.5, 206], tgt: [-5, 12, 240], fov: 48 },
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
await page.waitForTimeout(2500);
const ok = await page.evaluate(() => !!window.__READY__);
if (!ok) { console.log('not ready', logs, await page.evaluate(() => String(window.__ERROR__ || 'no-error'))); await browser.close(); process.exit(1); }
const info = await page.evaluate(() => window.__cathedral?.stats);
console.log(JSON.stringify(info));
for (const s of shots.filter(s => !filter || filter.split(',').some(f => s.name.includes(f)))) {
  await page.evaluate(({ s }) => {
    const C = window.__cathedral;
    C.setAutoRotate(false); C.setWireframe(false);
    C.controls.maxPolarAngle = Math.PI * 0.9;
    C.setNightT(s.night ? 1 : 0);
    C.goToView('hero', true);
    C.setCameraExact(s.pos, s.tgt, s.fov);
    document.body.classList.add('no-ui', 'ready');
  }, { s });
  await page.waitForTimeout(650);
  const p = `${outDir}/${prefix}_${s.name}.png`;
  await page.screenshot({ path: p, timeout: 180000 });
  console.log('saved', p);
}
if (logs.length) console.log(logs.join('\n'));
await browser.close();
