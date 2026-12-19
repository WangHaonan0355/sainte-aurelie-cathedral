import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-sandbox','--no-sandbox','--window-size=1200,800'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
page.setDefaultTimeout(300000);
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 200000 });
const res = await page.evaluate(() => {
  const C = window.__cathedral, T = C.THREE;
  const rc = new T.Raycaster();
  const names = ['Polished_Checker_Floor', 'Slate_Lead_Roofs', 'Stone_Ashlar', 'Carved_Limestone', 'Painted_Vaults', 'Shadow_Recesses'];
  const objs = [];
  C.scene.traverse(o => { if (o.isMesh && names.includes(o.name)) objs.push(o); });
  const exposed = [];
  for (let x = -27; x <= 27; x += 1.5) for (let z = -48; z <= 40; z += 1.5) {
    rc.set(new T.Vector3(x, 90, z), new T.Vector3(0, -1, 0));
    const hits = rc.intersectObjects(objs, false);
    if (hits.length && hits[0].object.name === 'Polished_Checker_Floor') exposed.push([x, z]);
  }
  const rows = {};
  for (const [x, z] of exposed) { (rows[z] = rows[z] || []).push(x); }
  const rowInfo = Object.entries(rows).map(([z, xs]) => `${z}: ${Math.min(...xs)}..${Math.max(...xs)} (${xs.length})`);
  return { count: exposed.length, rowInfo };
});
console.log(JSON.stringify(res.rowInfo, null, 1));
console.log('count', res.count);
await browser.close();
