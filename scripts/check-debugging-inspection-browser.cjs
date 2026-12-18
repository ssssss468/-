// Local mobile browser test of the real debugging panel.
// Only SDK, network, location, image and QR boundaries are replaced.
const path = require('node:path');
const fs = require('node:fs');
const {build} = require('vite');
const root = path.resolve(__dirname,'..');
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import {debuggingState,debuggingTaskErrors,debugTaskData} from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
const scene = new URLSearchParams(location.search).get('scene') || 'external';
const attachment = {name:'施工检查清单.pdf',url:'https://files.example.test/checklist.pdf',filePath:'construction/demo/checklist.pdf'};
const blank = {
  ticketId:'demo',revision:0,canEdit:scene!=='readonly',status:'pending_debugging',
  state:debuggingState.parse({appointmentAt:'2026-12-15T08:00:00.000Z'}),
  inspectionContext:{constructionInternal:scene==='internal',checklistStatus:scene==='missing'?'missing':scene==='legacy'?'legacy':scene==='unavailable'?'unavailable':'available',files:['missing','legacy','unavailable'].includes(scene)?[]:[attachment]},
  fields:{debugMode:'remote',values:{subsystemIds:['park','software']},source:{acceptanceRequirement:'online'},surveyAttachments:[],
    subsystems:[{id:'park',name:'停车场系统',productType:'停车收费',parkcode:'park-1',systemSoftware:'PMS'},
      {id:'software',name:'门禁系统',productType:'门禁',parkcode:'',systemSoftware:'门禁管理'}]}
};
window.doc = JSON.parse(localStorage.getItem(scene)||'null') || blank;
window.posts = [];
window.api = async (data, url) => {
  if (url?.endsWith('/subsystem-association')) {
    return {data:{ticketId:'demo',revision:window.doc.revision,canEdit:false,lockedReason:'测试档案已关联',
      selected:structuredClone(window.doc.fields.subsystems),items:[],hasMore:false}};
  }
  if(!data)return {data:structuredClone(window.doc)};
  window.posts.push(structuredClone(data));
  if(data.revision!==window.doc.revision)throw Error('工单已更新，请刷新');
  if(!['save','task'].includes(data.action))throw Error('unexpected test command');
  const old=window.doc.state.draft;
  const draft=structuredClone(data.draft);
  if(draft.values.equipmentConsistent!=='不一致')delete draft.values.inconsistentNote;
  if(!['非我司施工不合格','我司施工不合格'].includes(draft.values.constructionResult))delete draft.values.abnormalNote;
  if(data.action==='task'){
    const errors=debuggingTaskErrors(data.task,draft,window.doc.fields.values.subsystemIds,'online',window.doc.inspectionContext);
    if(errors.length)throw Error(errors.join('、'));
  }
  window.doc.state.done=window.doc.state.done.filter(task=>debugTaskData(task,old)===debugTaskData(task,draft));
  window.doc.state.draft=draft;
  if(data.action==='task')window.doc.state.done.push(data.task);
  window.doc.revision++;
  localStorage.setItem(scene,JSON.stringify(window.doc));
  return {data:structuredClone(window.doc)};
};
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={new QueryClient()}>
    <Debugging ticketId="demo"/>
  </QueryClientProvider>);
`;
async function bundle() {
  const fixture = path.join(root,'inspection-fixture.tsx');
  const result = await build({
    root,configFile:false,logLevel:'error',publicDir:false,
    resolve:{alias:{
      '@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
      '@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src'),
    }},
    plugins:[{
      name:'inspection-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='inspection-fixture.tsx')return fixture;
        if((name.startsWith('@lark-apaas/')&&!name.endsWith('.css')) || /\/(?:amap-checkin|ui\/image)$/.test(name) || name==='qrcode')return '\\0boundary';
      },
      load(id) {
        if(id===fixture)return entry;
        if(id==='\\0boundary')return `
          import React from 'react';
          export const axiosForBackend=Object.assign(({data,url})=>window.api(data,url),{get:url=>window.api(undefined,url),post:(url,data)=>window.api(data,url)});
          export const resolveAppUrl=x=>x,getDataloom=()=>{},getDefaultBucketId=()=>{};
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const Image=props=>React.createElement('img',props);
          export const locateForCheckin=async()=>({address:'测试地址',longitude:113,latitude:23});
          export default {toDataURL:async()=>''};
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'inspection-fixture.tsx',output:{codeSplitting:false}}},
  });
  return {js:result.output.find(file=>file.isEntry).code,css:result.output.find(file=>file.fileName.endsWith('.css')).source};
}
// Run this file first, then serve the generated directory on localhost and use
// ego-browser nodejs with the DOM-only verification rounds in the task record.
(async()=>{
  const {js,css}=await bundle();
  const output=path.resolve(process.env.INSPECTION_BUNDLE_ONLY || path.join(root,'.scratch/debugging-nodes-alignment/verify/browser-fixture'));
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'app.js'),js);
  fs.writeFileSync(path.join(output,'styles.css'),css);
  fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
  console.log('Fixture bundle written to '+output);
})().catch(error=>{console.error(error);process.exitCode=1;});
