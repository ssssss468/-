const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const Module = require('node:module');
require('reflect-metadata');
const originalResolve = Module._resolveFilename;
const root = path.resolve(__dirname, '../..');
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = path.join(root, 'dist/shared', name.slice(8));
  return originalResolve.call(this, name, parent, ...rest);
};
const { build } = require('vite');
const fields = require('../../dist/shared/delivery-source/delivery-fields');
const { DeliveryFieldsService } = require('../../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service');
const { mobileWorkInfo } = require('../../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.info');
const contractId = '11111111-1111-4111-8111-111111111111';
const point = { province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道', longitude: 113.1, latitude: 23 };
const context = { contractId, needConstruction: false, debugMode: 'none',
  source: { salesName: '隔离销售', serviceLevel: 'SLA-B', acceptanceRequirement: 'none' } };
let document = { ticketId: 'isolated', revision: 1, contractId, contractNo: 'QA',
  projectId: null, projectName: null, projectManagerName: '隔离负责人',
  needConstruction: false, debugMode: 'none', materialRows: [], subsystems: [],
  providerStaffNames: { constructionStaffName: null, debugStaffName: null, assistDebugStaffName: null },
  constructionTransferState: { canTransfer: false, reason: '隔离验证' },
  source: fields.readContractDeliverySource(context.source), missingFields: [],
  values: fields.readDeliveryFieldValues({ ...point, serviceAddress: '隔离服务地址',
    parkingContact: '隔离联系人', parkingContactPhone: '00000000000' }) };
const requests = [];
const logs = [];
const row = { id: 'isolated', ticketNo: 'QA', title: '隔离工单', currentNode: null, status: 'pending_project' };
const db = {
  update: () => ({ set: patch => ({ where: () => ({ returning: async () => {
    document = { ...document, values: patch.deliveryFields, revision: patch.deliveryRevision };
    return [{ id: 'isolated' }];
  } }) }) }),
};
const service = new DeliveryFieldsService(db, { writeLog: async (...args) => logs.push(args) });
service.context = async () => ({ row, projectId: null });
service.get = async () => structuredClone(document);
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter} from 'react-router-dom';
import Create from '@client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog';
import Fields from '@client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import WorkInfo from '@client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import Provider from '@client/src/delivery/ProviderAssignmentDetails';
import '@client/src/index.css';
const work=await fetch('/__work').then(r=>r.json());
createRoot(document.getElementById('root')).render(
<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><BrowserRouter>
{location.pathname==='/edit'?<Fields ticket={{id:'isolated'}} initiallyEditing/>:
location.pathname==='/detail'?<Fields ticket={{id:'isolated'}}/>:
location.pathname==='/work'?<WorkInfo work={work}/>:
location.pathname==='/provider'?<Provider data={{document:work.document,people:[],ticketNo:'QA',createdAt:new Date().toISOString()}}/>:
<Create open onOpenChange={()=>{}}/>}
</BrowserRouter></QueryClientProvider>);
`;
async function main() {
  const result = await build({
    root, configFile: false, publicDir: false, logLevel: 'error',
    resolve: { alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{
      name: 'isolated-create-fields', enforce: 'pre',
      resolveId(name) {
        if (name === 'fields-qa.tsx') return path.join(root, name);
        if (name.includes('getAxiosForBackend')) return '\0qa-http';
        if (name.endsWith('/useTickets')) return '\0qa-create';
        if (name.endsWith('/user-display') || name.endsWith('/DeliveryLocationPicker')) return '\0qa-unused';
        if (name.includes('/components/UniversalLink')) return '\0qa-link';
      },
      load(id) {
        if (id === path.join(root, 'fields-qa.tsx')) return entry;
        if (id === '\0qa-http') return `
const request=async({url,method='GET',data,params})=>{
const r=await fetch(url+'?'+new URLSearchParams(params),{method,headers:{'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
const body=await r.json();if(!r.ok)throw {response:{data:body,status:r.status}};return {data:body};
};export const axiosForBackend=Object.assign(request,{get:(url,options)=>request({url,params:options?.params})});`;
        if (id === '\0qa-create') return `
import {useMutation} from '@tanstack/react-query';
export const useCreateDeliveryTicket=()=>useMutation({mutationFn:async body=>{
const r=await fetch('/api/delivery-migrated/tickets/delivery',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const data=await r.json();if(!r.ok)throw Error(data.message);return data;}});`;
        if (id === '\0qa-unused') return 'export default ()=>null;export const UserDisplay=()=>null;';
        if (id === '\0qa-link') return "import {createElement} from 'react';export const UniversalLink=({to,children,...props})=>createElement('a',{href:to,...props},children);";
      },
    }],
    build: { write: false, target: 'esnext', cssCodeSplit: false, rollupOptions: { input: 'fields-qa.tsx' } },
  });
  const assets = new Map(result.output.map(item => [item.fileName, item]));
  const script = result.output.find(item => item.isEntry).fileName;
  const css = result.output.find(item => item.fileName.endsWith('.css')).fileName;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1:5289');
    res.setHeader('content-type', 'application/json;charset=utf-8');
    if (url.pathname === '/__evidence') return res.end(JSON.stringify({ boundary: 'isolated HTTP and in-memory DB', document, requests, logs }));
    if (url.pathname === '/__work') return res.end(JSON.stringify({
      ticketNo: 'QA', projectName: document.projectName, serviceAddress: document.values.serviceAddress,
      context: row, document, info: mobileWorkInfo(row, document, new Map(), { canViewAcceptanceFiles: false }),
    }));
    if (url.pathname.includes('/api/')) {
      let input = '';
      for await (const chunk of req) input += chunk;
      const data = input ? JSON.parse(input) : null;
      const record = { url: url.pathname, method: req.method, data };
      requests.push(record);
      try {
        let body = {};
        if (url.pathname.endsWith('/mobile-work/context')) body = { userId: 'isolated-user', staffId: contractId, staffName: '隔离创建人', canManage: true };
        else if (url.pathname.endsWith('/mobile-work')) body = [];
        else if (url.pathname.endsWith('/fields')) body = req.method === 'PUT'
          ? await service.save('isolated', data, 'isolated-user') : document;
        else if (url.pathname.endsWith('/project-manager')) body = { staffId: contractId, staffName: '隔离负责人', gridId: contractId };
        else if (url.pathname.endsWith('/geocode')) body = { ...point, serviceAddress: url.searchParams.get('address') };
        else if (url.pathname.endsWith('/erp-contracts/ensure')) body = { contractId, created: false };
        else if (url.pathname.endsWith('/erp-contracts')) body = {
          items: [{ recordId: 'qa', docNo: 'QA', title: '隔离合同', approvalStatus: 'approved', salesName: '隔离销售' }],
          total: 1, hasMore: false, page: 1, pageSize: 30,
        };
        else if (url.pathname.endsWith('/create-context')) body = context;
        else if (url.pathname.endsWith('/tickets/delivery')) {
          const parsed = fields.manualDeliveryCreateSchema.parse(data);
          document = { ...document, values: parsed.values };
          body = { id: 'isolated', ticketNo: 'QA' };
        }
        record.status = 200;
        return res.end(JSON.stringify(body));
      } catch (error) {
        record.status = 400;
        res.statusCode = 400;
        return res.end(JSON.stringify({ message: error.message, error: { message: error.message } }));
      }
    }
    const asset = assets.get(url.pathname.slice(1));
    if (asset) {
      res.setHeader('content-type', asset.type === 'chunk' ? 'application/javascript' : 'text/css');
      return res.end(asset.code ?? asset.source);
    }
    res.setHeader('content-type', 'text/html;charset=utf-8');
    if (url.pathname === '/mobile') {
      let html = fs.readFileSync(path.join(root, 'client/public/mobile-delivery-home.html'), 'utf8');
      html = html.replace('<head>', `<head><script>
const originalFetch=window.fetch;window.fetch=(url,options)=>{
const value=new URL(url,parent.location.href);
if(!value.pathname.includes('/api/'))return Promise.reject(Error('External resource disabled in isolated QA'));
return originalFetch(value.pathname+value.search,options);};</script>`);
      return res.end(`<iframe id="mobile" style="width:390px;height:844px" srcdoc="${html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></iframe>`);
    }
    res.end(`<html><head><link rel="stylesheet" href="/${css}"></head><body><div id="root"></div><script type="module" src="/${script}"></script></body></html>`);
  });
  server.listen(5289, '127.0.0.1', () => console.log('CREATE_FIELDS_QA_READY 5289'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
