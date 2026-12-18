const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {createHash} = require('node:crypto');
const {build} = require('vite');
const root = path.resolve(__dirname, '../../..');
const output = path.join(__dirname, 'build');
const source = [
  'client/src/delivery/ConstructionReviewPage.tsx',
  'client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel.tsx',
  'shared/delivery-source/construction-execution.ts',
];
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {ErrorBoundary} from 'react-error-boundary';
import {Toaster} from 'sonner';
import ReviewPage from '@client/src/delivery/ConstructionReviewPage';
import {installBackendErrorHandling} from '@client/src/lib/backend-http-errors';
import '@client/src/index.css';
window.qa={renderErrors:[],async control(value){return (await fetch('/qa/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)})).json()},async state(){return (await fetch('/qa/state')).json()}};
installBackendErrorHandling();
const cache=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}><BrowserRouter><ErrorBoundary onError={error=>window.qa.renderErrors.push(error.message)} fallbackRender={({error})=><p data-render-error>{error.message}</p>}><Routes><Route path="/delivery/construction-review/:id" element={<ReviewPage/>}/></Routes><Toaster/></ErrorBoundary></BrowserRouter></QueryClientProvider>);
`;
const original = () => ({
  ticket: {id:'isolated064',ticketNo:'SC-ISOLATED-064',title:'审核修改隔离项目',ticketType:'delivery',currentNode:'construction',status:'pending_internal_acceptance',needConstruction:true,checkinAt:'2026-12-16T07:00:00.000Z'},
  execution: {
    ticketId:'isolated064',revision:8,appointmentAt:'2026-12-16T06:00:00.000Z',needsCustomer:false,requirementsReady:true,requirements:[],budgetItems:[],
    state: {
      review:{result:'pending',reason:'',reviewer:null,at:null},reviewHistory:[],
      briefing:{appointmentAt:null,checkin:null,files:[],submittedAt:null,submittedBy:null,signature:null},
      draft:{files:{},hiddenRecords:[],progressPct:'',progressNote:'',abnormalReason:''},draftSaves:[],arrivalHistory:[],
      submittedBudget:[],submissions:[{submittedAt:'2026-12-16T08:10:00.000Z',sourceUrl:'https://example.invalid/isolated-checklist',budget:[],draft:{files:{},hiddenRecords:[],progressPct:'',progressNote:'',abnormalReason:''},review:{result:'pending',reason:'',reviewer:null,at:null}}],
      signIn:{time:'2026-12-16T07:00:00.000Z',longitude:121.4,latitude:31.2,address:'隔离现场'},
      submittedAt:'2026-12-16T08:10:00.000Z',completedAt:null,customerToken:null,customerReceivedAt:null,progress:[],
    },
  },
  revision:8,canReview:true,canChangeResult:true,reviewMode:'initial',reviewBlockReason:'',
});
let document = original();
let nextFailure = 0;
let readFailure = 0;
const requests = [];
const json = (response,status,value) => {
  response.writeHead(status,{'content-type':'application/json; charset=utf-8'});
  response.end(JSON.stringify(value));
};
async function bodyOf(request) {
  const parts = [];
  for await (const part of request) parts.push(part);
  return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {};
}
(async()=>{
  const result = await build({
    root,configFile:false,logLevel:'error',publicDir:false,
    resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
    plugins:[{
      name:'construction-review-edit-qa',enforce:'pre',
      resolveId(name) {
        if(name==='construction-review-edit-qa.tsx')return path.join(output,name);
        if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css'))return '\0qa-sdk';
      },
      load(id) {
        if(id===path.join(output,'construction-review-edit-qa.tsx'))return entry;
        if(id==='\0qa-sdk')return `
          import React from 'react';
          import axios from 'axios';
          export const axiosForBackend=axios.create();
          export const getAxiosForBackend=()=>axiosForBackend;
          export const resolveAppUrl=value=>value,getDefaultBucketId=()=>'isolated';
          export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async()=>{throw Error('not exercised in review QA')}})}});
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const Image=props=>React.createElement('img',props);
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'construction-review-edit-qa.tsx',output:{codeSplitting:false}}},
  });
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'app.js'),result.output.find(file=>file.isEntry).code);
  fs.writeFileSync(path.join(output,'styles.css'),result.output.find(file=>file.fileName.endsWith('.css')).source);
  fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
  fs.writeFileSync(path.join(__dirname,'source-manifest.json'),JSON.stringify({at:new Date().toISOString(),files:source.map(file=>({file,sha256:createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')}))},null,2));
  const server = http.createServer(async(request,response)=>{
    try {
      const pathname = new URL(request.url,'http://127.0.0.1').pathname;
      if(pathname==='/qa/state')return json(response,200,{document,requests});
      if(pathname==='/qa/control') {
        const control = await bodyOf(request);
        if(control.reset){document=original();nextFailure=0;readFailure=0;requests.length=0;}
        if(control.nextFailure!==undefined)nextFailure=control.nextFailure;
        if(control.readFailure!==undefined)readFailure=control.readFailure;
        if(control.locked){document.canChangeResult=false;document.reviewBlockReason='调试已有实际办理记录，不可修改施工审核结论；仍可更正审核说明';}
        if(control.readOnly){document.canReview=false;document.canChangeResult=false;document.reviewMode='unavailable';document.reviewBlockReason='当前施工审核只可查看';}
        return json(response,200,{document,requests});
      }
      if(pathname.startsWith('/api/')) {
        requests.push({at:new Date().toISOString(),method:request.method,path:pathname});
        if(request.method==='GET') {
          if(readFailure)return json(response,readFailure,{error:{message:readFailure===403?'仅施工审核群成员可审核本工单':'隔离读取失败'}});
          return json(response,200,pathname.endsWith('/review-execution')?document.execution:document);
        }
        const command = await bodyOf(request);
        requests.at(-1).body=command;
        if(nextFailure) {
          const status=nextFailure;nextFailure=0;
          return json(response,status,{error:{message:status===409?'工单已更新，请刷新后重试':status===403?'仅施工审核群成员可审核本工单':'审核结果保存失败，请重试'}});
        }
        if(command.revision!==document.revision)return json(response,409,{error:{message:'工单已更新，请刷新后重试'}});
        if(!document.canReview)return json(response,403,{error:{message:'无审核修改权限'}});
        const result=command.approve?'approved':'rejected';
        if(!document.canChangeResult&&result!==document.execution.state.review.result)return json(response,409,{error:{message:document.reviewBlockReason}});
        if(!command.approve&&!command.reason?.trim())return json(response,400,{error:{message:'请填写不通过原因'}});
        const before=structuredClone(document.execution.state.review);
        const after={result,reason:command.reason??'',reviewer:'isolated-reviewer',at:new Date().toISOString()};
        if(before.result!==after.result||before.reason!==after.reason) {
          document.execution.state.reviewHistory.push({submittedAt:'2026-12-16T08:10:00.000Z',changedAt:after.at,operator:'isolated-reviewer',previous:before,next:after});
          document.revision++;
          document.execution.revision=document.revision;
          document.execution.state.review=after;
          document.execution.state.submissions.at(-1).review=after;
          document.reviewMode='amend';
          document.ticket.currentNode=command.approve?'debugging':'construction';
          document.ticket.status=command.approve?'pending_subsystem':'in_progress';
          document.execution.state.completedAt=command.approve?after.at:null;
        }
        return json(response,200,document);
      }
      const file=pathname==='/app.js'?'app.js':pathname==='/styles.css'?'styles.css':'index.html';
      response.setHeader('content-type',file.endsWith('.js')?'application/javascript; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');
      response.end(fs.readFileSync(path.join(output,file)));
    } catch(error) {json(response,500,{error:{message:error.message}});}
  });
  server.listen(5187,'127.0.0.1',()=>console.log('Construction review QA listening on 127.0.0.1:5187'));
})().catch(error=>{console.error(error);process.exitCode=1;});
