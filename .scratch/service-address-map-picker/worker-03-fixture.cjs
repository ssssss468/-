// Isolated HTTP/DB/SDK fixture; real editor, picker, query cache and updateInfo.
// Run with node; no dependency installation and no production requests.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const Module = require('node:module');
const assert = require('node:assert/strict');
const { build } = require('vite');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const file = path.join(root, 'server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts');
const loaded = new Module(file, module);
loaded.paths = Module._nodeModulePaths(root);
const tables = { ticket: { id: 'id' } };
const decorator = () => () => {};
loaded.require = id => {
  if (id === '@nestjs/common') return {
    Injectable: decorator, Inject: decorator,
    BadRequestException: Error, ConflictException: Error, NotFoundException: Error,
  };
  if (id === 'drizzle-orm') return { eq: (_, id) => id };
  if (id.endsWith('/database/schema')) return tables;
  return {};
};
loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
}).outputText, file);
const { TicketFlowService } = loaded.exports;
const fixtures = {};
function fixture(type) {
  const row = {
    id: type, ticketType: type, title: `${type}原始工单`, contactName: '联系人甲', contactPhone: '123',
    serviceAddress: '原服务地址', province: '原省', city: '原市', district: '原区',
    status: 'in_progress', projectId: 'project-keep', handlerStaffId: 'handler-keep',
    checkinLongitude: 111, checkinLatitude: 22, deliveryRevision: 7,
  };
  const logs = [], posts = [], writes = [];
  const db = { update: table => {
    assert.equal(table, tables.ticket);
    return { set: patch => ({ where: async id => {
      assert.equal(id, type);
      assert.deepEqual(Object.keys(patch).sort(), [
        'title', 'contactName', 'contactPhone', 'province', 'city', 'district',
        'serviceAddress', 'updatedAt', 'updatedBy',
      ].sort());
      writes.push(structuredClone(patch));
      Object.assign(row, patch);
    } }) };
  } };
  const support = {
    getTicketOrThrow: async id => { assert.equal(id, type); return structuredClone(row); },
    getTicketDetail: async () => structuredClone(row),
    writeLog: async (...args) => logs.push(args),
  };
  const forbidden = new Proxy({}, { get: (_, key) => () => { throw Error(`Unexpected side effect: ${String(key)}`); } });
  const service = new TicketFlowService(db, support, forbidden, forbidden);
  return { row, logs, posts, writes, service, fail: false, hold: null };
}
for (const type of ['survey', 'aftersales']) fixtures[type] = fixture(type);
const entry = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider,useQuery} from '@tanstack/react-query';
import TicketInfoEditor from '@client/src/delivery/legacy/pages/ticket-detail/TicketInfoEditor';
import '@client/src/index.css';
const params = new URLSearchParams(location.search), type=params.get('type') || 'survey';
window.mapEvents={}; window.markerEvents={}; window.mapStarts=[];
const lnglat=(longitude,latitude)=>({getLng:()=>longitude,getLat:()=>latitude});
window.AMap={
 plugin:(_,done)=>done(),
 Map:class {constructor(_,options){window.mapStarts.push(options)} on(name,fn){window.mapEvents[name]=fn} add(){} setZoomAndCenter(){} destroy(){window.mapEvents={}}},
 Marker:class {on(name,fn){window.markerEvents[name]=fn} setPosition(){}},
 Geolocation:class {getCurrentPosition(done){done('error',{})}}
};
window.pick=(longitude,latitude)=>window.mapEvents.click({lnglat:lnglat(longitude,latitude)});
window.drag=(longitude,latitude)=>window.markerEvents.dragend({lnglat:lnglat(longitude,latitude)});
function App(){
 const {data}=useQuery({queryKey:['ticket',type],queryFn:()=>fetch('/api/delivery-migrated/tickets/'+type).then(r=>r.json())});
 if(!data)return <p>读取中</p>;
 return <><output id="detail">{JSON.stringify(data)}</output><TicketInfoEditor ticket={data}
 initiallyOpen={params.get('initial')==='1'} hideTrigger={params.get('initial')==='1'}/></>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={[params.get('edit')==='1'?'/?edit=1':'/']}>
 <QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><App/></QueryClientProvider>
</MemoryRouter>);
`;
async function start() {
  const result = await build({
    root, configFile: false, logLevel: 'error', publicDir: false,
    resolve: { alias: {
      '@/inspector.dev.css': path.join(root, 'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client': path.join(root, 'client'), '@shared': path.join(root, 'shared'), '@': path.join(root, 'client/src'),
    } },
    plugins: [{
      name: 'worker-03-fixture', enforce: 'pre',
      resolveId(id) {
        if (id === 'worker-03-fixture.tsx') return path.join(root, id);
        if (id === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return '\0fixture-http';
      },
      load(id) {
        if (id === path.join(root, 'worker-03-fixture.tsx')) return entry;
        if (id === '\0fixture-http') return `
          const request=async ({url,method='GET',data,params})=>{
            const query=params?'?'+new URLSearchParams(params):'';
            const r=await fetch(url+query,{method,headers:{'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
            const result=await r.json(); if(!r.ok)throw {response:{data:{error:{message:result.message}}}};
            return {data:result};
          };
          export const axiosForBackend=Object.assign(request,{get:(url,options)=>request({url,...options})});
        `;
      },
    }],
    build: { write: false, cssCodeSplit: false, rollupOptions: { input: 'worker-03-fixture.tsx', output: { codeSplitting: false } } },
  });
  const js = result.output.find(f => f.isEntry).code;
  const css = result.output.find(f => f.fileName.endsWith('.css')).source;
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const send = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
      if (url.pathname === '/app.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(js); return; }
      if (url.pathname === '/styles.css') { res.setHeader('Content-Type', 'text/css'); res.end(css); return; }
      const type = url.searchParams.get('type') || 'survey';
      if (url.pathname === '/__state') {
        const { row, logs, posts, writes } = fixtures[type];
        send({ row, logs, posts, writes }); return;
      }
      if (url.pathname === '/__control') {
        const f = fixtures[type];
        f.fail = url.searchParams.get('fail') === '1';
        if (url.searchParams.get('hold') === '1') f.hold = {};
        if (url.searchParams.get('release') === '1') { f.hold?.release?.(); f.hold = null; }
        send({ ok: true }); return;
      }
      if (url.pathname === '/api/delivery-migrated/maps/search') {
        send({items:[{id:'candidate',name:'候选现场',address:'广东省佛山市南海区',longitude:113.1,latitude:23.1}]}); return;
      }
      if (url.pathname === '/api/delivery-migrated/maps/reverse') {
        const longitude=Number(url.searchParams.get('longitude')), latitude=Number(url.searchParams.get('latitude'));
        if (longitude === 110) await new Promise(resolve => setTimeout(resolve, 250));
        if (longitude === 109) { res.statusCode=400; send({message:'夹具逆解析失败'}); return; }
        send({longitude,latitude,province:'广东省',city:'佛山市',district:longitude===114?'顺德区':'南海区',town:'测试街道',serviceAddress:'地图现场'+longitude}); return;
      }
      const match = url.pathname.match(/^\/api\/delivery-migrated\/tickets\/(survey|aftersales)(\/info)?$/);
      if (match) {
        const f = fixtures[match[1]];
        if (req.method === 'GET' && !match[2]) { send(structuredClone(f.row)); return; }
        assert.equal(req.method, 'POST'); assert.equal(match[2], '/info');
        let raw = ''; for await (const chunk of req) raw += chunk;
        const data = JSON.parse(raw); f.posts.push(structuredClone(data));
        assert.deepEqual(Object.keys(data).sort(), ['title','contactName','contactPhone','province','city','district','serviceAddress'].sort());
        if (f.hold) await new Promise(resolve => { f.hold.release = resolve; });
        if (f.fail) { res.statusCode=500; send({message:'夹具保存失败'}); return; }
        send(await f.service.updateInfo(match[1], data, 'fixture-operator')); return;
      }
      if (url.pathname !== '/') { res.statusCode=404; res.end(); return; }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
    } catch (error) { console.error(error); res.statusCode=500; res.end(JSON.stringify({message:error.message})); }
  });
  server.listen(5193, '127.0.0.1', () => console.log('worker-03 real component/service fixture: http://127.0.0.1:5193'));
}
start().catch(error => { console.error(error); process.exitCode = 1; });
