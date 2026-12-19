import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const result = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  minify: process.env.MINIFY !== '0',
  target: 'es2020',
  legalComments: 'none',
  write: false,
  loader: { '.glb': 'binary' },
  logLevel: 'info',
});
let js = result.outputFiles[0].text;
js = js.replace(/<\/script/gi, '<\\/script');
const wrapped = `window.__APP_FACTORY__ = function () {\n${js}\n};`;
const tpl = await readFile(path.join(root, 'src/index.template.html'), 'utf8');
const html = tpl.replace('/*__APP_BUNDLE__*/', () => wrapped);
await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log('built index.html', (html.length / 1024).toFixed(1), 'KB');
