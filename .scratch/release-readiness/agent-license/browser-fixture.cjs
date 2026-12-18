const path = require('node:path');
const { createServer } = require('node:http');
const { build } = require('vite');
const root = path.resolve(__dirname, '../..');
const fixture = path.join(root, 'license-readiness-fixture.tsx');
const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import LicensePage from '@client/src/delivery/legacy/pages/licenses/LicensePage';
import 'antd/dist/reset.css';
window.licenseTest={requests:[],pending:new Map(),finish(index,name,total=101){
  const request=this.pending.get(index);
  if(!request)throw Error('No pending request '+index);
  this.pending.delete(index);
  request.resolve({data:{data:{items:[{id:'fixture-'+index,license_code:name,pro_name:name}],total}}});
},fail(index){
  const request=this.pending.get(index);
  if(!request)throw Error('No pending request '+index);
  this.pending.delete(index);request.reject(Error('Controlled list failure'));
}};
createRoot(document.getElementById('root')).render(<LicensePage/>);
`;

async function main() {
  const bundle = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: { '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src') } },
    plugins: [{
      name: 'license-readiness-fixture', enforce: 'pre',
      resolveId(name, importer) {
        if (name === 'license-readiness-fixture.tsx') return fixture;
        if (name === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return '\0license-backend';
        if (importer?.endsWith('/LicensePage.tsx') &&
          ['./LicenseCreateForm', './LicenseAuthorizationForm', '../ticket-detail/TicketAttachment'].includes(name))
          return '\0license-unused:' + name;
      },
      load(id) {
        if (id === fixture) return entry;
        if (id.startsWith('\0license-unused:')) return `
          import React from 'react';
          export const TicketAttachment=()=>null;
          export default props=>React.createElement('button',{id:'fixture-save',onClick:()=>props.onSaved()},'Fixture saved callback');
        `;
        if (id === '\0license-backend') return `
          export const axiosForBackend={
            get:async()=>({data:{readConfigured:true,createConfigured:true,message:'Isolated fixture'}}),
            post:(url,body)=>new Promise((resolve,reject)=>{
              const index=window.licenseTest.requests.length;
              window.licenseTest.requests.push({url,body,index});
              window.licenseTest.pending.set(index,{resolve,reject});
            })
          };
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'license-readiness-fixture.tsx', output: { codeSplitting: false } } },
  });
  const javascript = bundle.output.find(file => file.isEntry).code;
  const css = bundle.output.filter(file => file.type === 'asset' && file.fileName.endsWith('.css')).map(file => file.source).join('\n');
  const server = createServer((request, response) => {
    if (request.url === '/app.js') {
      response.setHeader('content-type', 'text/javascript');
      response.end(javascript);
    } else {
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end('<!doctype html><html><head><meta charset="utf-8"><style>' + css + '</style></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
    }
  });
  server.listen(18874, '127.0.0.1', () => console.log('License fixture ready on http://127.0.0.1:18874'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
