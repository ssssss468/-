/* Integration fixture: real form components, mocked external APIs and AMap SDK. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
async function run() {
  const { createServer } = await import('vite');
  const server = await createServer({
    configFile: false, root, appType: 'custom', define: { 'process.env': '{}' },
    server: { port: 5186, host: '127.0.0.1', strictPort: true },
    optimizeDeps: { exclude: [
      '@lark-apaas/client-toolkit/utils/getAxiosForBackend',
      '@lark-apaas/client-toolkit/components/UniversalLink',
    ] },
    resolve: { alias: {
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'),
      '@': path.join(root, 'client/src'),
    } },
    plugins: [{
      name: 'fixture-sdk-boundaries',
      enforce: 'pre',
      resolveId(id) {
        if (id === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return '\0fixture-http';
        if (id === '@lark-apaas/client-toolkit/components/UniversalLink') return '\0fixture-link';
        if (id.endsWith('/business-ui/user-display')) return '\0fixture-user';
      },
      load(id) {
        if (id === '\0fixture-http') return `const http=async c=>({data:await window.fixtureRequest(c)});
http.get=(url,c={})=>http({...c,url,method:'GET'});
http.post=(url,data,c={})=>http({...c,url,data,method:'POST'});
export {http as axiosForBackend};`;
        if (id === '\0fixture-link') return `import React from 'react';export const UniversalLink=({to,...p})=>React.createElement('a',{href:to,...p});`;
        if (id === '\0fixture-user') return `import React from 'react';export const UserDisplay=({name,userId})=>React.createElement('span',null,name||userId||'测试销售员');`;
      },
    }],
  });
  server.middlewares.use(async (req, res) => {
    if (req.url.startsWith('/real-api/')) {
      const suffix = req.url.slice('/real-api'.length);
      if (!/^\/(?:delivery\/map-config|maps\/(?:search|reverse))(?:\?|$)/.test(suffix)) {
        res.statusCode = 403; return res.end('Read-only map proxy');
      }
      try {
        const cookies = JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE, '.pw-browser/aiservice-session.json'), 'utf8'));
        const csrf = cookies.find(c => c.name === 'suda-csrf-token')?.value;
        const response = await fetch('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated' + suffix, {
          headers: { cookie: cookies.map(c => `${c.name}=${c.value}`).join('; '),
            ...(csrf ? { 'x-suda-csrf-token': csrf } : {}) },
          redirect: 'manual', signal: AbortSignal.timeout(20000),
        });
        res.writeHead(response.status, { 'content-type': 'application/json;charset=utf-8' });
        return res.end(await response.text());
      } catch { res.statusCode = 502; return res.end('{"message":"Read-only map proxy failed"}'); }
    }
    if (!req.headers.accept?.includes('text/html')) { res.statusCode=404; return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html;charset=utf-8' });
    res.end(await server.transformIndexHtml(req.url, `<!doctype html><html><head><meta charset="utf-8"><title>服务地址地图选址隔离验收</title>
<style>body{font:14px Arial;margin:16px}button,input{padding:9px;margin:4px}input{min-width:240px}
[role=dialog]{background:white;border:1px solid #aaa;padding:16px;max-height:88vh;overflow:auto}
[data-radix-popper-content-wrapper]{background:#fff} [data-state=open][role=dialog]{position:relative}
ul{max-height:180px;overflow:auto}button{cursor:pointer}#root{max-width:1000px;margin:auto}</style>
</head><body><div id="root"></div><script type="module" src="/.scratch/service-address-map-picker/integration-entry.tsx"></script></body></html>`));
  });
  await server.listen();
  console.log('Integration fixture ready http://127.0.0.1:5186');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
