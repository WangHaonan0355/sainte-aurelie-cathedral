import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-sandbox','--no-sandbox','--window-size=1200,800'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(300000);
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 200000 });
const res = await page.evaluate(() => {
  const C = window.__cathedral, T = C.THREE;
  C.goToView('hero', true);
  C.setCameraExact([9.5, 6.4, 93], [0, 3.8, 66], 42);
  C.camera.updateMatrixWorld();
  const rc = new T.Raycaster();
  const out = [];
  // scan a small grid around the gold ball region (ndc)
  for (const nx of [-0.94, -0.92, -0.90, -0.88]) for (const ny of [-0.14, -0.10, -0.06]) {
    rc.setFromCamera(new T.Vector2(nx, ny), C.camera);
    const hits = rc.intersectObjects(C.scene.children, true).filter(h => h.object.isMesh && h.object.visible);
    if (hits.length) out.push({ nx, ny, hit: hits[0].object.name, p: hits[0].point.toArray().map(v => +v.toFixed(1)) });
  }
  return out;
});
console.log(JSON.stringify(res));
await browser.close();
