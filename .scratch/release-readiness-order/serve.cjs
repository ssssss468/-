const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const { buildFixture, row, id, load } = require('./fixture-data.cjs');
const { mobileWorkInfo } = load('server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts');
const root = path.resolve(__dirname, '../..');
const port = 5392;
const output = path.join(__dirname, 'browser-build');
const state = { fail: false, denied: false, version: 1, empty: false, noRequirements: false, urlOnly: false, requirementCase: null };
const history = [];
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {useState,useEffect} from 'react';
import Association from '@client/src/delivery/ProjectAssociationPage';
import PC from '@client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import Provider from '@client/src/delivery/ProviderAssignmentDetails';
import Work from '@client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import {installBackendErrorHandling} from '@client/src/lib/backend-http-errors';
import '@client/src/index.css';
installBackendErrorHandling();
function Demo({kind}) {
 const [data,setData]=useState(null);
 useEffect(()=>{fetch('/qa/data').then(r=>r.json()).then(setData)},[]);
 if(!data)return <p>正在读取</p>;
 return <main className="mx-auto max-w-3xl p-4" data-view={kind}>
  {kind==='pc'?<PC ticket={{id:data.document.ticketId,ticketType:'delivery'}}/>:kind==='provider'?<Provider data={{document:data.document,people:[],ticketNo:data.work.ticketNo,title:data.work.context.title,createdAt:data.work.createdAt,contractName:data.document.contractName}}/>:<Work work={data.work} compact={kind==='compact'}/>}
 </main>;
}
createRoot(document.getElementById('root')).render(
 <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>
 <BrowserRouter><Routes>
 <Route path="/qa/pc" element={<Demo kind="pc"/>}/><Route path="/qa/provider" element={<Demo kind="provider"/>}/>
 <Route path="/qa/mobile" element={<Demo kind="mobile"/>}/><Route path="/qa/compact" element={<Demo kind="compact"/>}/>
 <Route path="/delivery/associate/:id" element={<Association/>}/>
 </Routes></BrowserRouter></QueryClientProvider>);
`;
const sdk = `
import React from 'react';import axios from 'axios';
export const axiosForBackend=axios.create();
export const getAxiosForBackend=()=>axiosForBackend;
export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
export const resolveAppUrl=value=>value;
export class UserService {async listUsersByIds(){return {users:[]}}}
export class UserProfileService {}
export class DepartmentService {}
export class ChatService {}
export const getAssetsUrl=value=>value;
export const getEnv=()=>({});
export const logger={warn(){},error(){},info(){}};
export const getDataloom=()=>{throw Error('No storage calls authorized in this fixture')};
export const getDefaultBucketId=()=>'isolated';
`;
function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json;charset=utf-8' });
  res.end(JSON.stringify(data));
}
(async () => {
  const data = await buildFixture();
  const result = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{ name: 'order-parity-fixture', enforce: 'pre',
      resolveId(value) {
        if (value === 'qa.tsx') return path.join(output, value);
        if (value.startsWith('@lark-apaas/') && !value.endsWith('.css')) return '\0isolated-sdk';
      },
      load(value) {
        if (value === path.join(output, 'qa.tsx')) return entry;
        if (value === '\0isolated-sdk') return sdk;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'qa.tsx', output: { codeSplitting: false } } },
  });
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'app.js'), result.output.find(item => item.isEntry).code);
  fs.writeFileSync(path.join(output, 'app.css'), result.output.find(item => item.fileName.endsWith('.css'))?.source ?? '');
  const appHtml = '<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script></html>';
  const mobileHtml = fs.readFileSync(path.join(root, 'client/public/mobile-delivery-home.html'), 'utf8');
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const route = url.pathname.replace('/app/app_17jva2s4uvj', '');
    if (route === '/qa/control') {
      let body = ''; for await (const part of req) body += part;
      Object.assign(state, JSON.parse(body || '{}'));
      return json(res, 200, state);
    }
    const current = JSON.parse(JSON.stringify(data));
    current.document.values.serviceAddress += ' v' + state.version;
    current.detail.document.values.serviceAddress = current.document.values.serviceAddress;
    current.detail.serviceAddress = current.document.values.serviceAddress;
    current.work.serviceAddress = current.document.values.serviceAddress;
    if (state.empty || state.noRequirements) {
      const document = current.document;
      Object.assign(document.values, {
        constructionChecklistUrl: '', constructionProjectList: '', constructionProjectListUrl: '',
        debugProjectList: '', debugProjectListUrl: '', plannedConstructionStart: '', plannedConstructionEnd: '',
      });
      document.providerStaffNames = { constructionStaffName: null, debugStaffName: null, assistDebugStaffName: null };
      if (state.empty) {
        document.contractNo = null;
        document.contractName = null;
        document.projectId = null;
        document.projectName = null;
        document.projectManagerName = null;
        document.materialRows = [];
        document.subsystems = [];
        document.needConstruction = null;
        document.debugMode = null;
        document.salesDisplayName = null;
        Object.assign(document.source, { salesName: '', salesUserId: '', serviceLevel: '', acceptanceRequirement: null });
        Object.assign(document.values, { serviceLevel: '', operatorInfo: '', parkingContact: '', parkingContactPhone: '' });
      } else {
        document.needConstruction = false;
        document.debugMode = 'none';
      }
    }
    if (state.urlOnly) {
      Object.assign(current.document.values, {
        constructionProjectList: '', constructionProjectListUrl: 'https://example.com/url-only-construction.pdf',
        debugProjectList: '', debugProjectListUrl: 'https://example.com/url-only-debug.pdf',
      });
    }
    if (state.requirementCase) {
      const cases = {
        both: { needConstruction: true, debugMode: 'onsite' },
        constructionOnly: { needConstruction: true, debugMode: 'none' },
        debugOnly: { needConstruction: false, debugMode: 'onsite' },
        neither: { needConstruction: false, debugMode: 'none' },
        unknown: { needConstruction: null, debugMode: null },
      };
      Object.assign(current.document, cases[state.requirementCase]);
      current.document.source.acceptanceRequirement = 'none';
    }
    if (state.empty || state.noRequirements || state.urlOnly || state.requirementCase) {
      current.detail.document = {
        ...current.document,
        values: { ...current.document.values, manualSource: undefined, constructionDraft: undefined, acceptanceFiles: [] },
        source: { ...current.document.source, erpSource: undefined },
        surveyAttachments: [],
      };
      current.work.projectName = current.document.projectName;
      current.work.info = mobileWorkInfo({ ...row, contactName: null, contactPhone: null }, current.document,
        new Map(), { canViewAcceptanceFiles: false });
    }
    if (route === '/qa/data') return json(res, 200, current);
    if (route === '/qa/history') return json(res, 200, history);
    if (route.startsWith('/api/')) {
      history.push({ method: req.method, path: route });
      if (state.denied) return json(res, 403, { message: '仅本任务办理人可查看', error: { message: '仅本任务办理人可查看' } });
      if (route.endsWith('/mobile-work/context')) return json(res, 200, { userId: 'isolated', canManage: true });
      if (route.endsWith('/tickets')) return json(res, 200, { items: [{ ...row, id, createdAt: row.createdAt.toISOString() }], total: 1 });
      if (route.endsWith('/ticket')) return json(res, state.fail ? 500 : 200, state.fail ? { message: '隔离详情失败' } : current.detail);
      if (route.endsWith('/fields')) return json(res, state.fail ? 500 : 200, state.fail ? { error: { message: '隔离详情失败' } } : current.document);
      if (route.endsWith('/tickets/' + id)) return json(res, 200, {
        ...row, contactName: state.empty ? null : row.contactName, contactPhone: state.empty ? null : row.contactPhone,
        createdAt: row.createdAt.toISOString(),
      });
      return json(res, 200, { job: { state: 'complete', name: '隔离办理人' }, ticketNo: row.ticketNo,
        contractNo: data.document.contractNo, contractName: '共同合同', revision: 3, canComplete: false, canRetry: false });
    }
    if (route === '/qa/home') {
      res.writeHead(200, { 'content-type': 'text/html;charset=utf-8' });
      return res.end('<!doctype html><html><meta charset="utf-8"><iframe id="home" style="width:390px;height:844px;border:0"></iframe><script>document.querySelector("iframe").srcdoc=' + JSON.stringify(mobileHtml).replace(/<\//g, '<\\/') + '</script></html>');
    }
    const name = route === '/app.js' ? 'app.js' : route === '/app.css' ? 'app.css' : null;
    res.setHeader('content-type', name?.endsWith('.js') ? 'application/javascript' : name?.endsWith('.css') ? 'text/css' : 'text/html;charset=utf-8');
    res.end(name ? fs.readFileSync(path.join(output, name)) : appHtml);
  }).listen(port, '127.0.0.1', () => console.log('ORDER_PARITY_READY http://127.0.0.1:' + port));
})().catch(error => { console.error(error); process.exitCode = 1; });
