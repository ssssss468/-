// Isolated on-site debugging journey. Only the SDK, location, upload and server
// boundary are simulated. The real panel and check-in action render in Chromium.
const path = require('node:path');
const fs = require('node:fs');
const { build } = require('vite');
const root = path.resolve(__dirname, '..');
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import {debuggingState} from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
const subsystem={id:'base:recTEST',name:'测试车场',source:'base',productType:'车场',photoCategories:['0'],missingFields:[],parkcode:'test',systemSoftware:'PMS'};
const original={
 ticketId:'demo',revision:0,canEdit:true,status:'pending_debugging',
 state:debuggingState.parse({appointmentAt:'2026-12-16T08:00:00.000Z'}),
 inspectionContext:{constructionInternal:false,checklistStatus:'legacy',files:[]},
 fields:{debugMode:'onsite',values:{subsystemIds:[subsystem.id]},subsystems:[subsystem],source:{acceptanceRequirement:'online'},surveyAttachments:[]}
};
window.doc=JSON.parse(localStorage.getItem('onsite-journey')||'null')||original;
window.posts=[];
window.api=async (action,data)=>{
 if(action==='get')return {data:structuredClone(window.doc)};
 window.posts.push(structuredClone(data));
 if(data.revision!==window.doc.revision)throw Error('工单已更新，请刷新');
 const state=window.doc.state,active=state.visits.at(-1),now=new Date().toISOString();
 if(data.action==='depart'){
  if(state.departedAt||active&&!active.outAt)throw Error('本次已出发或签到');
  state.departedAt=now;
 }else if(data.action==='sign'){
  if(!state.appointmentAt||active&&!active.outAt)throw Error('签到前置条件不满足');
  state.visits.push({at:now,departedAt:state.departedAt,longitude:data.longitude,latitude:data.latitude,address:'测试街道 30 号',staffId:'worker',userId:'worker',signFile:data.file??null,outAt:null,outFile:null,arrivalHistory:[]});
 }else if(data.action==='appointment'){
  state.appointmentAt=data.appointmentAt;
 }else if(data.action==='temporary'){
  if(!active||active.outAt)throw Error('尚未签到或已经签退');
  active.outAt=now;active.outFile=data.file;state.departedAt=null;
 }else if(data.action==='correctArrival'){
  const visit=state.visits[data.visitIndex];
  if(!visit||visit.at!==data.recordedAt)throw Error('签到记录不匹配');
  visit.arrivalHistory.push({recordedAt:visit.at,previous:visit.arrivalHistory.at(-1)?.arrivalAt||visit.at,arrivalAt:data.arrivalAt,operatorId:'worker',visitIndex:data.visitIndex,changedAt:now});
 }else throw Error('fixture command unsupported: '+data.action);
 window.doc.revision++;
 localStorage.setItem('onsite-journey',JSON.stringify(window.doc));
 return {data:structuredClone(window.doc)};
};
createRoot(document.getElementById('root')).render(
 <QueryClientProvider client={new QueryClient()}><Debugging ticketId="demo"/></QueryClientProvider>
);
`;
async function bundle() {
 const fixture = path.join(root, 'onsite-signin-fixture.tsx');
 const result = await build({
  root,configFile:false,logLevel:'error',publicDir:false,
  resolve:{alias:{
   '@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),
   '@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src'),
  }},
  plugins:[{
   name:'onsite-signin-fixture',enforce:'pre',
   resolveId(name){
    if(name==='onsite-signin-fixture.tsx')return fixture;
    if(name.endsWith('SubsystemAssociationPanel'))return '\0association-boundary';
    if((name.startsWith('@lark-apaas/')&&!name.endsWith('.css'))||/\/(?:amap-checkin|ui\/image)$/.test(name)||name==='qrcode')return '\0boundary';
   },
   load(id){
    if(id===fixture)return entry;
    if(id==='\0association-boundary')return "import React from 'react';export default function Association(){return React.createElement('div',null,'已关联测试车场')}";
    if(id==='\0boundary')return `
     import React from 'react';
     export const axiosForBackend={get:()=>window.api('get'),post:(_,data)=>window.api('post',data)};
     export const resolveAppUrl=x=>x,getDefaultBucketId=()=>'',getDataloom=async()=>({storage:{from:()=>({uploadFile:async (_file,{filePath})=>({error:null,data:{download_url:'https://files.example.test/'+filePath,file_path:filePath}})})}});
     export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
     export const Image=props=>React.createElement('img',props);
     export const locateForCheckin=async()=>({address:'测试街道 30 号',longitude:113.12345,latitude:23.12345});
     export default {toDataURL:async()=>''};
    `;
   },
  }],
  build:{write:false,cssCodeSplit:false,rollupOptions:{input:'onsite-signin-fixture.tsx',output:{codeSplitting:false}}},
 });
 return {js:result.output.find(file=>file.isEntry).code,css:result.output.find(file=>file.fileName.endsWith('.css')).source};
}
(async()=>{
 const {js,css}=await bundle();
 const output=path.join(root,'.scratch','debugging-signin-fixture');
 fs.mkdirSync(output,{recursive:true});
 fs.writeFileSync(path.join(output,'app.js'),js);
 fs.writeFileSync(path.join(output,'styles.css'),css);
 fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
 console.log(output);
})().catch(error=>{console.error(error);process.exitCode=1});
