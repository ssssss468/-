import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import tailwind from '@tailwindcss/vite';
const dir = import.meta.dirname;
const boundary = path.join(dir, 'boundary.tsx').replaceAll('\\', '/');
await build({
  configFile: false, publicDir: false, logLevel: 'error', cacheDir: dir + '/cache',
  plugins: [tailwind(), { name: 'isolated-platform', enforce: 'pre', resolveId(id) {
    if (id.startsWith('@lark-apaas/') || id.endsWith('/amap-checkin') || id.endsWith('/business-ui/user-display')) return boundary;
  } }],
  resolve: { alias: { '@shared': path.resolve('shared'), '@client': path.resolve('client'), '@': path.resolve('client/src') } },
  build: { outDir: dir + '/preview', emptyOutDir: true, rollupOptions: { input: dir + '/preview.tsx', output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]' } } },
});
if (!process.argv.includes('--build-only')) http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/app.js' || pathname === '/app.css') {
    res.setHeader('content-type', pathname.endsWith('.js') ? 'text/javascript' : 'text/css');
    return res.end(fs.readFileSync(dir + '/preview' + pathname));
  }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');
}).listen(5278, '127.0.0.1', () => console.log('Readiness UI fixture http://127.0.0.1:5278, isolated APIs, no production writes'));
