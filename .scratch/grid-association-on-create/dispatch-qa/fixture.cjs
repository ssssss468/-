const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const root = path.resolve(__dirname, '../../..');
const provider = '55555555-5555-4555-8555-555555555555';
const worker = '22222222-2222-4222-8222-222222222222';
const requests = [];
let saved = false;
let fail = false;
const json = (response, status, value) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(value));
};
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import ProviderAssignmentPage from '@client/src/delivery/ProviderAssignmentPage';
import '@client/src/index.css';
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}><BrowserRouter><Routes><Route path="/delivery/provider-assignment/:id" element={<ProviderAssignmentPage/>}/></Routes></BrowserRouter></QueryClientProvider>);
`;
(async () => {
  const output = await build({
    root, configFile: false, publicDir: false, logLevel: 'error',
    resolve: { alias: { '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'), '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src') } },
    plugins: [{
      name: 'dispatch-qa', enforce: 'pre',
      resolveId(name) {
        if (name === 'dispatch-qa.tsx') return path.join(__dirname, name);
        if (name.startsWith('@lark-apaas/') && !name.endsWith('.css')) return '\0qa-sdk';
      },
      load(id) {
        if (id === path.join(__dirname, 'dispatch-qa.tsx')) return entry;
        if (id === '\0qa-sdk') return `
          import React from 'react';import axios from 'axios';
          export const axiosForBackend=axios.create();
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const Image=props=>React.createElement('img',props);
          export const resolveAppUrl=value=>value;
          export const logger={error(){},warn(){},info(){},debug(){}};
          export const getEnv=()=>({});
          export const getAssetsUrl=value=>value;
          export class UserProfileService{async getUserProfile(){return {};}}
          export class UserService{async searchUsers(){return {items:[]};}}
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'dispatch-qa.tsx', output: { codeSplitting: false } } },
  });
  const javascript = output.output.find(file => file.isEntry).code;
  const css = output.output.find(file => file.fileName.endsWith('.css')).source;
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/app.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end(javascript); }
    if (url.pathname === '/styles.css') { response.writeHead(200, { 'content-type': 'text/css' }); return response.end(css); }
    if (url.pathname === '/qa/state') return json(response, 200, { saved, requests });
    if (url.pathname === '/qa/fail') { fail = true; return json(response, 200, { success: true }); }
    if (request.method === 'POST' && url.pathname.endsWith('/complete')) {
      const parts = [];
      for await (const part of request) parts.push(part);
      const body = JSON.parse(Buffer.concat(parts).toString('utf8'));
      requests.push(body);
      if (fail) { fail = false; return json(response, 409, { error: { message: '工单已更新，请刷新后重试' } }); }
      saved = true;
      return json(response, 200, { success: true });
    }
    if (url.pathname.endsWith('/providers')) return json(response, 200, { items: [{ id: provider, name: '隔离施工单位' }] });
    if (url.pathname.endsWith('/provider-staff')) return json(response, 200, { items: [{ id: worker, name: '隔离施工人员' }] });
    if (url.pathname.endsWith('/project-lists')) {
      if (url.searchParams.get('purpose') === 'debugging') return json(response, 503, { message: '不应读取调试资料' });
      return json(response, 200, { items: [{ id: 'construction.pdf', name: '隔离施工交底.pdf', url: 'https://example.test/construction.pdf' }] });
    }
    if (url.pathname.startsWith('/api/')) return json(response, 200, {
      selectedStaff: saved ? [{ id: worker, name: '隔离施工人员' }] : [],
      ticketNo: 'SC-ISOLATED-DISPATCH', projectName: '隔离派单项目', revision: saved ? 2 : 1,
      needsDebug: true, constructionStaffId: saved ? worker : '', debugStaffId: '44444444-4444-4444-8444-444444444444',
      constructionChecklistUrl: saved ? 'https://example.test/budget' : '',
      constructionProjectList: saved ? '隔离施工交底.pdf' : '',
      constructionProjectListUrl: saved ? 'https://example.test/construction.pdf' : '',
      debugProjectList: '历史调试交底', debugProjectListUrl: 'https://example.test/existing-debug',
      canComplete: !saved, job: { state: saved ? 'complete' : 'pending', card: 'sent', name: '隔离施工组' },
    });
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  });
  server.listen(5397, '127.0.0.1', () => console.log('dispatch QA listening 5397'));
})();
