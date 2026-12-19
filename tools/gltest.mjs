import { chromium } from 'playwright';
const sets = [
  ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'],
  ['--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=egl','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=angle','--use-angle=gl','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=angle','--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist','--no-sandbox'],
];
for (const args of sets) {
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args });
    const page = await browser.newPage();
    const r = await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'NO_GL';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return (gl instanceof WebGL2RenderingContext ? 'webgl2 ' : 'webgl1 ') + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown');
    });
    console.log(JSON.stringify(args), '=>', r);
  } catch (e) { console.log(JSON.stringify(args), 'ERR', e.message.split('\n')[0]); }
  finally { await browser?.close(); }
}
