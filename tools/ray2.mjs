import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-sandbox','--no-sandbox','--window-size=1200,800'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
const res = await page.evaluate(() => {
  const C = window.__cathedral, T = C.THREE;
  const rc = new T.Raycaster();
  const out = [];
  const pts = [[11, -25], [10, -30], [12, -20], [9, -33], [0, -44], [13.5, -25], [12, -10], [20, -10], [18, -12], [12, 10], [13.5, 0], [12, 25]];
  for (const [x, z] of pts) {
    rc.set(new T.Vector3(x, 60, z), new T.Vector3(0, -1, 0));
    const hits = rc.intersectObjects(C.scene.children, true).filter(h => h.object.visible && h.object.type === 'Mesh' && h.object.name && !h.object.name.startsWith('Town'));
    out.push({ x, z, hits: hits.slice(0, 4).map(h => `${h.object.name}@y=${h.point.y.toFixed(2)}`) });
  }
  // floor mesh bounds
  const fl = C.scene.getObjectByName('Polished_Checker_Floor');
  let bb = null;
  if (fl) { fl.geometry.computeBoundingBox(); const b = fl.geometry.boundingBox; bb = [b.min.toArray().map(v=>+v.toFixed(1)), b.max.toArray().map(v=>+v.toFixed(1))]; }
  return { out, bb };
});
console.log(JSON.stringify(res, null, 1));
await browser.close();
