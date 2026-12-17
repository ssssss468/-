const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { build } = require('vite');
const root = process.cwd(), dir = path.join(root, '.scratch/mobile-create-direct');
let mode = 'pending', pending = [], requests = [];
const context = () => mode === 'forbidden' ? { canManage: false } : { canManage: true, userId: 'isolated-manager' };
(async () => {
  const built = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { dedupe: ['react', 'react-dom'], alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{ name: 'map-isolation', enforce: 'pre', resolveId(id) {
      if (id.endsWith('/DeliveryLocationPicker')) return '\0map';
    }, load(id) { if (id === '\0map') return 'export default function Map(){return null;}'; } }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: path.join(dir, 'preview.tsx') } },
  });
  const js = built.output.find(x => x.isEntry).code;
  const css = built.output.find(x => x.fileName.endsWith('.css'))?.source || '';
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/__qa') {
      if (url.searchParams.has('mode')) {
        mode = url.searchParams.get('mode');
        for (const response of pending.splice(0)) if (!response.destroyed) {
          response.writeHead(mode === 'error' ? 503 : mode === 'expired' ? 401 : 200);
          response.end(JSON.stringify(mode === 'error' ? { message: '隔离身份服务暂不可用' } :
            mode === 'expired' ? { message: '登录已过期' } : context()));
        }
      }
      if (url.searchParams.has('reset')) requests = [];
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ mode, requests })); return;
    }
    if (url.pathname.includes('/api/')) {
      requests.push({ method: req.method, path: url.pathname });
      res.setHeader('content-type', 'application/json');
      if (req.method !== 'GET') { res.writeHead(405); res.end('{}'); return; }
      if (url.pathname.endsWith('/mobile-work/context')) {
        if (mode === 'pending') { pending.push(res); return; }
        if (mode === 'error' || mode === 'expired') {
          res.writeHead(mode === 'error' ? 503 : 401);
          res.end(JSON.stringify({ message: mode === 'error' ? '隔离身份服务暂不可用' : '登录已过期' })); return;
        }
        res.end(JSON.stringify(context())); return;
      }
      res.end(JSON.stringify({ items: [], total: 0 })); return;
    }
    if (url.pathname === '/app.js') { res.setHeader('content-type', 'application/javascript'); res.end(js); return; }
    if (url.pathname === '/style.css') { res.setHeader('content-type', 'text/css'); res.end(css); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  }).listen(5393, '127.0.0.1', () => console.log('Isolated create entry ready on 5393'));
})().catch(error => { console.error(error); process.exitCode = 1; });
