import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
let esbuild;
try { esbuild = await import('esbuild'); } catch { esbuild = createRequire('/opt/npm-tools/node_modules/x.js')('esbuild'); }
const out = await esbuild.build({ entryPoints: ['src/App.tsx'], bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, nodePaths: ['/opt/npm-tools/node_modules'], charset: 'utf8' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/styles.css', 'utf8');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/mirsam.html', `<!doctype html><html lang="ar" dir="rtl" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مِرسَم</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap"><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`);
console.log('dist/mirsam.html', Math.round(js.length / 1024), 'KB');
