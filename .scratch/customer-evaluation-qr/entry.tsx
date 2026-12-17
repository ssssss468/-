
import { createRoot } from 'react-dom/client';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import Construction from '@client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel';
import Debugging from '@client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel';
import Acceptance from '@client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel';
import { constructionStateSchema,CONSTRUCTION_BASE_REQUIREMENTS } from '@shared/delivery-source/construction-execution';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import '@client/src/index.css';
import '@client/src/delivery/legacy/pages/m/mobile.css';
const params=new URLSearchParams(location.search),scene=params.get('scene')||'construction',complete=params.has('complete'),readonly=params.has('readonly');
const at='2026-12-16T01:00:00Z';
const ticket={id:'demo',ticketNo:'隔离验证单',currentNode:'construction',status:'pending_construction'};
const state=constructionStateSchema.parse({});

if(complete){state.signIn={time:at,longitude:113,latitude:23,address:'隔离数据'};state.submittedAt=at;state.customerReceivedAt=at;}
window.doc=scene==='construction'?{ticketId:'demo',revision:1,appointmentAt:complete?at:null,state,needsCustomer:!params.has('noCustomer'),requirementsReady:true,requirements:CONSTRUCTION_BASE_REQUIREMENTS,budgetItems:[]}:scene==='acceptance'?{ticketId:'demo',ticketNo:'隔离验证单',revision:1,started:true,projectName:'隔离项目',assigneeName:'隔离办理人',requirement:'online',state:complete?'complete':'pending',files:[],note:'',canEdit:!readonly}:null;
if(scene==='debugging'){
 const debug=debuggingState.parse({});
 if(complete){debug.appointmentAt=at;debug.done=['inspection','devices','training','acceptance'];debug.receiptAt=at;debug.customerAt=at;debug.visits=[{at,longitude:113,latitude:23,address:'隔离数据',staffId:'fixture',userId:'fixture',departedAt:null,outAt:at,outFile:null,signFile:{name:'签到',url:'https://example.com/a.jpg',filePath:'a'}}];debug.returnPunch={at,longitude:113,latitude:23,staffId:'fixture',userId:'fixture'};}
 window.doc={ticketId:'demo',revision:1,status:'pending_debugging',currentNode:'debugging',state:debug,canEdit:!readonly,fields:{debugMode:params.has('remote')?'remote':'onsite',source:{acceptanceRequirement:'online'},values:{subsystemIds:[]},subsystems:[],surveyAttachments:[]}};
}

const missing=params.has('missing');
if(scene==='construction'){
 window.doc.state.customerToken=missing?null:'a'.repeat(64);
 window.doc.state.signIn={time:at,longitude:113,latitude:23,address:'隔离地点'};
 window.doc.state.saves=[];
}
if(scene==='debugging'&&!missing){window.doc.state.customerToken='b'.repeat(48);window.doc.state.receiptAt=at;}
window.clipboardWrites=[];
Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async items=>{
 if(params.has('denied'))throw new DOMException('denied','NotAllowedError');
 const blob=await items[0].getType('image/png');
 window.clipboardWrites.push({types:items[0].types,type:blob.type,size:blob.size,signature:[...new Uint8Array(await blob.arrayBuffer()).slice(0,8)]});
}}});
if(params.has('unsupported'))Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
window.posts=[];

window.api=async(method,url,body)=>{
 if(url.includes('subsystem-association'))return {data:{ticketId:'demo',revision:1,canEdit:false,selected:[],items:[],hasMore:false}};
 if(method==='POST'){
  window.posts.push(body);
  if(body.action==='qr'){window.doc.state.customerToken='a'.repeat(64);window.doc.revision++;}else if(body.action==='save'){if(scene==='acceptance'){window.doc.note=body.note;window.doc.files=body.files;}else window.doc.state.draft=body.draft;window.doc.revision++;}
  else throw Error('fixture forbids business submission');
 }
 return {data:structuredClone(window.doc)};
};
window.cache=new QueryClient({defaultOptions:{queries:{retry:false}}});
createRoot(document.getElementById('root')).render(<QueryClientProvider client={window.cache}><main className="delivery-mobile work-page">{scene==='construction'?<Construction ticket={ticket} readOnly={readonly}/>:scene==='debugging'?<Debugging ticketId="demo" readOnly={readonly}/>:<Acceptance ticketId="demo" readOnly={readonly}/>}</main></QueryClientProvider>);
