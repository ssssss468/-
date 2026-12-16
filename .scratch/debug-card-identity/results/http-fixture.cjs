const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {build} = require('vite');
const root = path.resolve(__dirname, '../../..');
const output = path.join(__dirname, 'http-fixture');
const entry = `
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {BrowserRouter,Routes,Route} from 'react-router-dom';
import {ErrorBoundary} from 'react-error-boundary';
import {Toaster} from 'sonner';
import MyWorkPage from '@client/src/delivery/legacy/pages/m/MyWorkPage';
import Construction from '@client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import Acceptance from '@client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel';
import {installBackendErrorHandling,requireSuccessfulResponse} from '@client/src/lib/backend-http-errors';
import {axiosForBackend} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import '@client/src/index.css';
const params=new URLSearchParams(location.search);
window.qa={status:Number(params.get('status')||200),postStatus:403,requests:[],renderErrors:[],matrix:[]};
window.qa.work={id:'fixture064',ticketNo:'SC-ISOLATED-064',projectName:'身份入口隔离项目',serviceAddress:'隔离地址',createdAt:'2026-12-16T07:00:00.000Z',tasks:[{id:'debugging',label:'调试任务',progress:'待施工完成后办理'}],context:{id:'fixture064',ticketNo:'SC-ISOLATED-064',ticketType:'delivery',title:'隔离任务',status:'pending_construction',currentNode:'construction',needConstruction:true,checkinAt:null},info:{constructionStaffName:'已绑定人员',debugStaffName:'已绑定人员',records:[]}};
window.qa.acceptance={ticketId:'fixture064',revision:3,canEdit:true,started:true,ticketNo:'SC-ISOLATED-064',projectName:'身份入口隔离项目',requirement:'online',assigneeName:'隔离验收人',state:'pending',files:[],note:''};
window.qa.respond=async config=>{
 const isPost=config.method==='post';
 const status=isPost?window.qa.postStatus:window.qa.status;
 window.qa.requests.push({url:config.url,method:config.method,status});
 let data=status>=400?{error:{code:status===403?'FORBIDDEN':'REQUEST_FAILED',message:status===403?'未获分配本工单任务':status===404?'工单不存在':'服务暂不可用，请稍后重试'}}:config.url.includes('/acceptance/')?structuredClone(window.qa.acceptance):config.url.endsWith('/mobile-work')?[structuredClone(window.qa.work)]:structuredClone(window.qa.work);
 return {status,statusText:status>=400?'Error':'OK',data,headers:{},config};
};
if(params.get('guard')!=='off')installBackendErrorHandling();
window.qa.runMatrix=async()=>{
 const results=[];
 for(const status of [200,201,204,400,403,404,409,500,503]){
  const response={status,data:status>=400?{error:{message:'隔离错误'+status}}:{id:'kept'},headers:{},config:{headers:{}}};
  try{const result=requireSuccessfulResponse(response);if(status>=400)throw Error('unrejected '+status);if(result!==response)throw Error('successful response changed');results.push({status,passed:true,preservedResponse:true});}
  catch(error){if(status<400||error.response!==response||error.response.status!==status||error.message!=='隔离错误'+status)throw error;results.push({status,passed:true,rejected:true,preservedResponse:true});}
 }
 let succeeded=false;
 try{await axiosForBackend.post('/isolated-write',{});succeeded=true;}catch(error){results.push({write403:!succeeded,status:error.response?.status,message:error.message});}
 if(succeeded)throw Error('write403 reached success');
 window.qa.matrix=results;return results;
};
const cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
window.qa.restore=()=>{window.qa.status=200;};
const screen=params.get('screen')||'work';
const panel=screen==='construction'?<Construction ticket={window.qa.work.context}/>:screen==='debugging'?<Debugging ticketId="fixture064"/>:screen==='acceptance'?<Acceptance ticketId="fixture064"/>:null;
createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}><BrowserRouter><ErrorBoundary onError={error=>window.qa.renderErrors.push(error.message)} fallbackRender={({error})=><div data-global-error>{'GLOBAL RENDER ERROR: '+error.message}</div>}>{panel||<Routes><Route path="/delivery/m" element={<MyWorkPage/>}/><Route path="/delivery/m/work/:id" element={<MyWorkPage/>}/></Routes>}<Toaster/></ErrorBoundary></BrowserRouter></QueryClientProvider>);
`;
(async () => {
  const result = await build({
    root, configFile:false, logLevel:'error', publicDir:false,
    resolve:{alias:{'@/inspector.dev.css':path.join(root,'node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css'),'@client':path.join(root,'client'),'@shared':path.join(root,'shared'),'@':path.join(root,'client/src')}},
    plugins:[{
      name:'http-status-ui-fixture',enforce:'pre',
      resolveId(name) {
        if(name==='http-status-ui-fixture.tsx')return path.join(output,name);
        if(name.startsWith('@lark-apaas/')&&!name.endsWith('.css'))return '\0sdk-boundary';
      },
      load(id) {
        if(id===path.join(output,'http-status-ui-fixture.tsx'))return entry;
        if(id==='\0sdk-boundary')return `
          import React from 'react';
          import axios from 'axios';
          export const axiosForBackend=axios.create({adapter:config=>window.qa.respond(config)});
          export const getAxiosForBackend=()=>axiosForBackend;
          export const resolveAppUrl=value=>value,getDefaultBucketId=()=>'isolated';
          export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async()=>{throw Error('no files in status fixture')}})}});
          export const UniversalLink=({to,children,...props})=>React.createElement('a',{href:to,...props},children);
          export const Image=props=>React.createElement('img',props);
        `;
      },
    }],
    build:{write:false,cssCodeSplit:false,rollupOptions:{input:'http-status-ui-fixture.tsx',output:{codeSplitting:false}}},
  });
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'app.js'),result.output.find(file=>file.isEntry).code);
  fs.writeFileSync(path.join(output,'styles.css'),result.output.find(file=>file.fileName.endsWith('.css')).source);
  fs.writeFileSync(path.join(output,'index.html'),'<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body><main id="root"></main><script type="module" src="/app.js"></script></body></html>');
  const server=http.createServer((request,response)=>{
    const pathname=new URL(request.url,'http://127.0.0.1').pathname;
    const file=pathname==='/app.js'?'app.js':pathname==='/styles.css'?'styles.css':'index.html';
    response.setHeader('content-type',file.endsWith('.js')?'application/javascript; charset=utf-8':file.endsWith('.css')?'text/css; charset=utf-8':'text/html; charset=utf-8');
    response.end(fs.readFileSync(path.join(output,file)));
  });
  server.listen(5186,'127.0.0.1',()=>console.log('HTTP fixture listening on 127.0.0.1:5186'));
})().catch(error=>{console.error(error);process.exitCode=1;});
