const path = require('node:path');
const { createServer } = require('node:http');
const { build } = require('vite');
async function main() {
  const root = process.cwd();
  const fixture = path.join(root, 'readiness-picker-fixture.tsx');
  const bundle = await build({
    root, configFile: false, publicDir: false, logLevel: 'error',
    resolve: { alias: { '@': path.join(root, 'client/src') } },
    plugins: [{
      name: 'readiness-picker', enforce: 'pre',
      resolveId(name) {
        if (name === 'readiness-picker-fixture.tsx') return fixture;
        if (name.endsWith('/service-context') || name === './service-context') return '\0context';
        if (name === '@/api' || name.replaceAll('\\', '/').endsWith('/client/src/api')) return '\0api';
        if (name.endsWith('/lib/api-error')) return '\0errors';
      },
      load(id) {
        if (id === '\0context') return `export const useService=()=>({demo:false,metadata:{connected:true},version:1});`;
        if (id === '\0errors') return `export const getApiErrorMessage=String;`;
        if (id === '\0api') return `export const serviceCenter={list:async()=>({items:[{id:'two',name:'第二位联系人',values:{}}],hasMore:false})};`;
        if (id === fixture) return `
          import React,{useState} from 'react';
          import {createRoot} from 'react-dom/client';
          import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
          import {LinkPicker} from '@/pages/service-center/LinkPicker';
          function App(){
            const [disabled,setDisabled]=useState(false),[value,setValue]=useState(['one']),[labels,setLabels]=useState(['第一位联系人']);
            return <main><button id="toggle" onClick={()=>setDisabled(!disabled)}>切换禁用</button>
              <LinkPicker target="contacts" multiple={location.search.includes('multiple')} value={value} labels={labels} disabled={disabled} onChange={(ids,names)=>{setValue(ids);setLabels(names)}}/>
              <output id="value">{value.join(',')}</output><output id="disabled">{String(disabled)}</output></main>;
          }
          createRoot(document.getElementById('root')).render(<QueryClientProvider client={new QueryClient()}><App/></QueryClientProvider>);
        `;
      },
    }],
    build: { write: false, rollupOptions: { input: 'readiness-picker-fixture.tsx' } },
  });
  const js = bundle.output.find(file => file.isEntry).code;
  createServer((req, res) => {
    res.setHeader('content-type', req.url === '/app.js' ? 'text/javascript' : 'text/html');
    res.end(req.url === '/app.js' ? js : '<div id="root"></div><script type="module" src="/app.js"></script>');
  }).listen(18831, '127.0.0.1', () => console.log('READINESS_PICKER_READY http://127.0.0.1:18831'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
