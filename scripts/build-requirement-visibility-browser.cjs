// Build the real detail components with isolated HTTP, SDK and map boundaries.
// Serve the output on localhost, then execute the DOM/CDP ego rounds in the task directory.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {build} = require('vite');
const root = path.resolve(__dirname, '..');
const directory = path.join(root, '.scratch/requirement-field-visibility/browser');
const entry = `
import {createRoot} from 'react-dom/client';
import {useState} from 'react';
import {BrowserRouter} from 'react-router-dom';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Readonly from '@client/src/delivery/DeliveryReadonlyFields';
import Panel from '@client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel';
import WorkInfoDetails from '@client/src/delivery/legacy/pages/m/components/WorkInfoDetails';
import {deliveryFieldValuesSchema,contractDeliverySourceSchema} from '@shared/delivery-source/delivery-fields';
import '@client/src/index.css';
const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
const initial = JSON.parse(localStorage.getItem('requirement-visibility-scenario') || 'null') || {construction:false,debugging:false,residual:true,view:'pc'};
function makeDoc(scenario) {
 const v = deliveryFieldValuesSchema.parse({
  serviceAddress:'广东省佛山市测试地址', parkingContact:'联系人', parkingContactPhone:'13800000000',
  constructionStaffId:scenario.residual?'11111111-1111-4111-8111-111111111111':'',
  debugStaffId:scenario.residual?'22222222-2222-4222-8222-222222222222':'',
  assistDebugStaffId:scenario.residual?'33333333-3333-4333-8333-333333333333':'',
  plannedConstructionStart:scenario.residual?'2026-12-16T08:00:00Z':'',
  plannedConstructionEnd:scenario.residual?'2026-12-16T09:00:00Z':'',
  constructionChecklistUrl:scenario.residual?'https://example.test/construction-list':'',
  constructionProjectList:scenario.residual?'历史施工交底':'',
  constructionProjectListUrl:scenario.residual?'https://example.test/construction-brief':'',
  debugProjectList:scenario.residual?'历史调试交底':'',
  debugProjectListUrl:scenario.residual?'https://example.test/debug-brief':''
 });
 return {ticketId:'visibility-order',revision:7,needConstruction:scenario.construction,
  debugMode:scenario.debugging===null?null:scenario.debugging?'onsite':'none',values:v,projectId:null,projectName:null,
  contractNo:'测试合同',source:contractDeliverySourceSchema.parse({acceptanceRequirement:'none'}),
  providerStaffNames:{constructionStaffName:scenario.residual?'历史施工人':null,debugStaffName:scenario.residual?'历史调试人':null,assistDebugStaffName:scenario.residual?'历史协助人':null},
  constructionTransferState:{canTransfer:true,reason:scenario.construction===false?'无需施工':''},
  materialRows:[],subsystems:[],surveyAttachments:[],missingFields:[]};
}
window.doc = makeDoc(initial);
window.reads = 0;
window.api = async () => {window.reads++;return {data:structuredClone(window.doc)};};
function App() {
 const [scenario,setScenario] = useState(initial);
 window.setScenario = next => {
  window.doc = makeDoc(next);
  localStorage.setItem('requirement-visibility-scenario',JSON.stringify(next));
  client.setQueryData(['delivery-fields','visibility-order'],structuredClone(window.doc));
  setScenario(next);
 };
 const doc = window.doc, v=doc.values;
 const work = {ticketNo:'SC-TEST-VISIBILITY',createdAt:'2026-12-16T06:00:00Z',projectName:'测试项目',serviceAddress:v.serviceAddress,
  context:{title:'按要求展示验证',status:'pending_acceptance',currentNode:'acceptance'},
  info:{constructionRequirement:scenario.construction===null?null:scenario.construction?'需施工':'无需施工',
   debugRequirement:scenario.debugging===null?null:scenario.debugging?'需调试':'无需调试',
   acceptanceRequirement:'无需验收',plannedConstructionStart:v.plannedConstructionStart,plannedConstructionEnd:v.plannedConstructionEnd,
   ...doc.providerStaffNames,parkingContact:v.parkingContact,parkingContactPhone:v.parkingContactPhone,
   constructionChecklistUrl:v.constructionChecklistUrl,constructionProjectList:v.constructionProjectList,constructionProjectListUrl:v.constructionProjectListUrl,
   debugProjectList:v.debugProjectList,debugProjectListUrl:v.debugProjectListUrl,subsystems:[],records:[]}};
 return <main className="mx-auto max-w-5xl space-y-5 p-4" data-ready="true" data-scene={JSON.stringify(scenario)}>
  <h1 className="text-xl font-semibold">交付工单</h1>
  {scenario.view==='mobile'?<section data-view="mobile"><WorkInfoDetails work={work}/></section>:<>
    <section data-view="panel"><Panel ticket={{id:'visibility-order',ticketType:'delivery',currentNode:'acceptance',status:'pending_acceptance'}}/></section>
    <details data-view="standalone"><summary>查看工单共用详情</summary><Readonly document={doc}/></details>
  </>}
 </main>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><QueryClientProvider client={client}><App/></QueryClientProvider></BrowserRouter>);
`;
(async () => {
  const fixture = path.join(root, 'requirement-visibility-fixture.tsx');
  const bundle = await build({
    root,configFile:false,logLevel:'error',publicDir:false,
    resolve:{alias:{
      '@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src'),
    }},
    plugins:[{
      name:'requirement-visibility-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='requirement-visibility-fixture.tsx')return fixture;
        if(name.endsWith('/api/delivery-fields'))return '\0fields-api';
        if(name.endsWith('/user-display'))return '\0user-display';
        if(name.endsWith('/DeliveryLocationPicker'))return '\0location';
        if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css'))return '\0sdk';
      },
      load(id) {
        if(id===fixture)return entry;
        if(id==='\0fields-api')return 'export const getDeliveryFields=async()=>{window.reads++;return structuredClone(window.doc)};export const saveDeliveryFields=async()=>{throw Error("Read-only fixture")};';
        if(id==='\0location')return 'export default ()=>null;';
        if(id==='\0user-display')return 'export const UserDisplay=()=>null;';
        if(id==='\0sdk')return `
          import React from 'react';
          export const axiosForBackend=Object.assign(()=>window.api(),{get:()=>window.api(),post:()=>{throw Error('Read-only fixture')}});
          export const resolveAppUrl=value=>value;
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const Image=props=>React.createElement('img',props);
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'requirement-visibility-fixture.tsx',output:{codeSplitting:false}}},
  });
  fs.mkdirSync(directory,{recursive:true});
  fs.writeFileSync(path.join(directory,'app.js'),bundle.output.find(file=>file.isEntry).code);
  fs.writeFileSync(path.join(directory,'styles.css'),bundle.output.find(file=>file.fileName.endsWith('.css')).source);
  fs.writeFileSync(path.join(directory,'index.html'),'<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  const components = [
    'client/src/delivery/DeliveryReadonlyFields.tsx',
    'client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx',
    'client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields.tsx',
    'client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx',
  ];
  fs.writeFileSync(path.join(directory,'source.json'),JSON.stringify({
    builtAt:new Date().toISOString(),
    components:Object.fromEntries(components.map(file=>[file,createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')])),
  },null,2)+'\n');
  console.log('Built real component fixture at '+directory);
})().catch(error=>{console.error(error);process.exitCode=1;});
