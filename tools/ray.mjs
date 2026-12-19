import { chromium } from 'playwright';

const browser = await chromium.launch({
  headless: false, executablePath: '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--no-sandbox', '--window-size=1620,1040'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on('pageerror', e => console.log('ERR', e.message));
await page.goto('file:///workspace/index.html?rotate=0&ui=0', { waitUntil: 'load' });
await page.waitForFunction('window.__READY__ || window.__ERROR__', null, { timeout: 180000 });
const out = await page.evaluate(() => {
  const C = window.__cathedral;
  const { THREE, scene, camera } = C;
  C.goToView('nave', true);
  camera.updateMatrixWorld();
  const rc = new THREE.Raycaster();
  const res = [];
  const pts = [[-0.5, 0.3], [-0.6, 0.6], [-0.2, 0.15], [-0.75, 0.1], [-0.4, 0.75]];
  for (const [x, y] of pts) {
    rc.setFromCamera(new THREE.Vector2(x, y), camera);
    const hits = rc.intersectObjects(scene.children, true).filter(h => h.object.visible && h.object.isMesh).slice(0, 4);
    res.push({ ndc: [x, y], hits: hits.map(h => ({ name: h.object.name, parent: h.object.parent?.name, dist: +h.distance.toFixed(2), p: [h.point.x, h.point.y, h.point.z].map(v => +v.toFixed(2)), mat: h.object.material?.color?.getHexString?.(), side: h.object.material?.side })) });
  }
  // list all meshes with their bounding boxes for 'dark' bucket
  const meshInfo = [];
  scene.traverse(o => {
    if (o.isMesh) {
      const g = o.geometry; g.computeBoundingBox();
      const bb = g.boundingBox;
      meshInfo.push({ name: o.name, parent: o.parent?.name, mat: o.material?.color?.getHexString?.(), tris: g.attributes.position ? g.attributes.position.count / 3 : 0, bb: [bb.min.toArray().map(v => +v.toFixed(1)), bb.max.toArray().map(v => +v.toFixed(1))] });
    }
  });
  return { cam: camera.position.toArray(), res, meshInfo: meshInfo.slice(0, 60) };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
