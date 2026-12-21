require('./register-server-ts.cjs');
const path = require('node:path');
const fs = require('node:fs');
const { createServer } = require('node:http');
const { build } = require('vite');
const { licenseAttachmentsError } = require('../shared/delivery-source/license-attachments.ts');
const root = path.resolve(__dirname, '..');
const port = 18767;
const entry = `
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import LicenseFiles from '@client/src/delivery/legacy/pages/licenses/LicenseFileUpload';
function App(){
 const [files,setFiles]=useState([]),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 useEffect(()=>{fetch('/state').then(response=>response.json()).then(data=>setFiles(data.files));},[]);
 window.currentFiles=files;
 return <main><h1>授权文件受控验证</h1><LicenseFiles value={files} onChange={setFiles} onUploadingChange={setBusy}/>
 <button id="save" disabled={busy} onClick={async()=>{const response=await fetch('/save',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({files})});setResult(response.ok?'已保存':'保存失败');}}>保存申请文件</button>
 <p role="status" id="saved">{result}</p><output id="count">{files.length}</output></main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;

async function main() {
  const fixture = path.join(root, 'license-files-fixture.tsx');
  const bundle = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: { '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src') } },
    plugins: [{
      name: 'license-files-boundaries', enforce: 'pre',
      resolveId(name) {
        if (name === 'license-files-fixture.tsx') return fixture;
        if (name.startsWith('@lark-apaas/')) return '\0license-file-boundary';
      },
      load(id) {
        if (id === fixture) return entry;
        if (id === '\0license-file-boundary') return `
          import React from 'react';
          export const axiosForBackend={get:async()=>({data:{prefix:'software-licenses/tester/'}})};
          export const getDefaultBucketId=()=> 'controlled-bucket';
          export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file,options)=>{
            const response=await fetch('/upload',{method:'POST',headers:{'x-file-path':encodeURIComponent(options.filePath),'x-force-failure':window.failUpload?'yes':'no'},body:file});
            if(!response.ok)return {error:Error('受控上传失败')};
            return {error:null,data:await response.json()};
          }})}});
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'license-files-fixture.tsx', output: { codeSplitting: false } } },
  });
  const javascript = bundle.output.find(file => file.isEntry).code;
  const saved = { files: [], uploads: 0 };
  const stored = new Map();
  const server = createServer(async (request, response) => {
    try {
      if (request.url === '/app.js') { response.setHeader('content-type', 'text/javascript'); response.end(javascript); return; }
      if (request.url === '/state') { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify(saved)); return; }
      if (request.url === '/upload' || request.url === '/save') {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const content = Buffer.concat(chunks);
        if (request.url === '/upload') {
          if (request.headers['x-force-failure'] === 'yes') { response.statusCode = 503; response.end(); return; }
          const filePath = decodeURIComponent(request.headers['x-file-path']);
          stored.set(filePath, content);
          saved.uploads++;
          response.setHeader('content-type', 'application/json');
          response.end(JSON.stringify({ file_path: filePath, download_url: 'http://127.0.0.1:' + port + '/stored?path=' + encodeURIComponent(filePath) }));
          return;
        }
        const payload = JSON.parse(content);
        const error = licenseAttachmentsError(payload.files, 'software-licenses/tester/');
        if (error) { response.statusCode = 400; response.end(error); return; }
        saved.files = payload.files;
        response.end(JSON.stringify({ saved: true }));
        return;
      }
      if (request.url.startsWith('/stored?')) {
        const filePath = new URL(request.url, 'http://127.0.0.1').searchParams.get('path');
        response.end(stored.get(filePath) ?? '');
        return;
      }
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
    } catch { response.statusCode = 500; response.end('fixture request failed'); }
  });
  server.listen(port, '127.0.0.1', () => console.log('License file fixture ready http://127.0.0.1:' + port));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
