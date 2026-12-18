import React from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import Construction from '../../client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import Debugging from '../../client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import ConstructionCustomer from '../../client/src/delivery/legacy/pages/m/ConstructionAcceptancePage';
import DebuggingCustomer from '../../client/src/delivery/legacy/pages/m/DebuggingAcceptancePage';
import {constructionStateSchema,CONSTRUCTION_BASE_REQUIREMENTS} from '@shared/delivery-source/construction-execution';
import {debuggingState} from '@shared/delivery-source/debugging-execution';
import '../../client/src/index.css';
import '../../client/src/delivery/legacy/pages/m/mobile.css';
const p=new URLSearchParams(location.search),scene=p.get('scene')||'construction',ready=p.has('ready'),complete=p.has('complete'),readonly=p.has('readonly'),review=p.has('review'),requirement=p.get('requirement')||'none',debug=p.has('debug');
const at='2026-12-16T09:00:00.000Z',token='a'.repeat(64);
const cstate=constructionStateSchema.parse({customerToken:token,...(ready?{submittedAt:at,review:{result:'approved',at,reviewer:'fixture'}}:{}),...(complete?{customerReceivedAt:at,customerEvaluation:{comment:'施工评价独立记录',acceptanceResult:'合格',handoverNote:'资料已移交'}}:{})});
const dstate=debuggingState.parse({customerToken:token,...(ready?{receiptAt:at}:{}),...(complete?{customerAt:at,done:['inspection','devices','training','acceptance']}:{}),appointmentAt:at,visits:[{at,longitude:113,latitude:23,address:'隔离地点',staffId:'fixture',userId:'fixture',outAt:null,outFile:null,signFile:null}]});
const construction={ticketId:'demo',revision:1,appointmentAt:at,state:cstate,needsCustomer:true,customerIncludesAcceptance:!debug&&requirement==='offline_ours',requirementsReady:true,requirements:CONSTRUCTION_BASE_REQUIREMENTS,budgetItems:[]};
const debugging={ticketId:'demo',revision:1,currentNode:'debugging',status:ready?'pending_customer_acceptance':'pending_debugging',state:dstate,canEdit:!readonly,inspectionContext:{constructionInternal:false,checklistStatus:'not_applicable',files:[]},fields:{debugMode:'onsite',source:{acceptanceRequirement:requirement},values:{subsystemIds:[],operatorInfo:''},subsystems:[],surveyAttachments:[]}};
const key='evaluation-fixture:'+p.toString();
const stored=sessionStorage.getItem(key);
(window as any).documents=stored?JSON.parse(stored):{construction,debugging};
(window as any).posts=[];
(window as any).api=async(method:string,url:string,body:any)=>{
 const ds=(window as any).documents;
 const domain=url.includes('debugging')?'debugging':'construction';
 if(url.includes('customer/')||url.includes('construction-customer/')){
  const doc=ds[domain],isConstruction=domain==='construction';
  if(method==='POST'){
   (window as any).posts.push({method,url,body});
   if(!ready)throw Error('当前不可提交客户评价');
   if(isConstruction){doc.state.customerReceivedAt=at;doc.state.customerEvaluation=body;}else{doc.state.customerAt=at;doc.state.done=[...new Set([...doc.state.done,'acceptance'])];}
   sessionStorage.setItem(key,JSON.stringify(ds));
  }
  return {data:{ticketNo:'SC-ISOLATED',projectName:'隔离评价测试',receivedAt:isConstruction?doc.state.customerReceivedAt:doc.state.customerAt,ready,includesAcceptance:!debug&&requirement==='offline_ours',customerIncludesAcceptance:!debug&&requirement==='offline_ours',evaluation:doc.state.customerEvaluation}};
 }
 if(url.includes('subsystem-association'))return {data:{ticketId:'demo',revision:1,canEdit:false,selected:[],items:[],hasMore:false}};
 if(method!=='GET'){
  (window as any).posts.push({method,url,body});
  if(body.action==='qr')ds.construction.state.customerToken=token;
  else throw Error('隔离夹具禁止代办正式业务操作');
 }
 return {data:structuredClone(ds[domain])};
};
const ticket={id:'demo',ticketNo:'SC-ISOLATED',currentNode:'construction',status:ready?'pending_customer_acceptance':'in_progress'};
(window as any).cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
const component=scene==='construction'?<Construction ticket={ticket as any} readOnly={readonly} reviewAccess={review}/>:scene==='debugging'?<Debugging ticketId="demo" readOnly={readonly} reviewAccess={review}/>:scene==='construction-customer'?<ConstructionCustomer/>:<DebuggingCustomer/>;
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={(window as any).cache}><MemoryRouter initialEntries={['/fixture/demo/'+token]}><Routes><Route path="/fixture/:id/:token" element={<main className="delivery-mobile work-page">{component}</main>}/></Routes></MemoryRouter></QueryClientProvider>);
