import { chromium } from 'playwright';
const exes = ['/usr/bin/google-chrome', '/usr/bin/chromium', undefined];
const sets = [
  ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'],
  ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox','--disable-gpu-sandbox'],
  ['--enable-webgl','--ignore-gpu-blocklist','--no-sandbox','--disable-gpu-sandbox'],
];
for (const exe of exes) for (const args of sets) {
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: exe, args });
    const page = await browser.newPage();
    const r = await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'NO_GL';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return (gl instanceof WebGL2RenderingContext ? 'webgl2 ' : 'webgl1 ') + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown');
    });
    console.log(exe, JSON.stringify(args), '=>', r);
  } catch (e) { console.log(exe, JSON.stringify(args), 'ERR', e.message.split('\n')[0]); }
  finally { await browser?.close(); }
}
