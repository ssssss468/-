import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createRequire} from 'node:module';
import {build} from 'vite';
import tailwind from '@tailwindcss/vite';
const require=createRequire(import.meta.url),ts=require('typescript');
const dir=import.meta.dirname,root=path.resolve(dir,'../..');
function load(file){
 const source=fs.readFileSync(file,'utf8'),module={exports:{}};
 const localRequire=name=>name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name);
 new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(localRequire,module,module.exports);
 return module.exports;
}
const {readDeliveryFieldValues,readContractDeliverySource}=load(root+'/shared/delivery-source/delivery-fields.ts');
await build({configFile:false,publicDir:false,logLevel:'error',cacheDir:dir+'/cache',plugins:[tailwind(),{
 name:'isolate-unrelated-integrations',enforce:'pre',resolveId(id){
  if(id.startsWith('@lark-apaas/')&&!id.endsWith('.css'))return dir+'/boundary.tsx';
  if(id.endsWith('/business-ui/user-display'))return dir+'/boundary.tsx';
  if(id.endsWith('/WorkInfoDetails'))return '\0workinfo';
  if(/(BriefingPanel|ConstructionExecutionPanel|DebuggingExecutionPanel|AcceptanceExecutionPanel|SubsystemAssociationPanel|TicketActionBar|DeliveryProviderTransferFields|DeliveryLocationPicker)$/.test(id))return '\0unused';
  if(id.endsWith('/TicketTimeline'))return '\0timeline';
 },load(id){
  if(id==='\0unused')return 'export default function Unrelated(){return null;}';
  if(id==='\0workinfo')return 'export default function Unrelated(){return null;};export const WorkSubmissionRecords=()=>null;';
  if(id==='\0timeline')return 'export const TicketTimeline=()=>null;';
 }}],resolve:{alias:{'@/inspector.dev.css':root+'/node_modules/@lark-apaas/client-toolkit/lib/inspector.dev.css','@shared':root+'/shared','@client':root+'/client','@':root+'/client/src'}},
 build:{outDir:dir+'/preview',emptyOutDir:true,cssCodeSplit:false,rollupOptions:{input:dir+'/entry.tsx',output:{entryFileNames:'app.js',assetFileNames:'app.[ext]'}}}});
let role='admin',denyPersonal=false,traffic=[],tickets=[],docs={},writes=[];
function reset(){
 role='admin';denyPersonal=false;traffic=[];writes=[];docs={};
 tickets=Array.from({length:31},(_,i)=>{
  const id='11111111-1111-4111-8111-'+String(i+1).padStart(12,'0');
  const ticket={id,ticketNo:'SC-TEST-'+(i+1),title:'隔离工单 '+(i+1),projectName:null,serviceAddress:'广东省佛山市测试路'+i,contactName:'原联系人',contactPhone:'13800138000',ticketType:i===1?'survey':i===2?'aftersales':'delivery',status:i===0?'pending_project':i===3?'completed':i===4?'cancelled':'pending_construction',currentNode:'construction',createdAt:'2026-12-17T00:00:00Z',logs:[],execRecords:[],needConstruction:false};
  docs[id]={ticketId:id,revision:1,contractId:null,contractNo:'TEST',projectId:null,projectName:null,projectAddress:null,projectManagerName:null,erpOrderNo:null,needConstruction:false,debugMode:'none',surveyTicketNo:null,
   source:readContractDeliverySource({}),values:readDeliveryFieldValues({serviceAddress:ticket.serviceAddress,parkingContact:'原联系人',parkingContactPhone:'13800138000'}),
   materialRows:[],surveyAttachments:[],subsystems:[],providerStaffNames:{constructionStaffName:null,debugStaffName:null,assistDebugStaffName:null},constructionTransferState:{canTransfer:false,reason:'无需施工'},missingFields:[]};
  return ticket;
 });
}reset();
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),p=url.pathname;
 const send=(data,status=200)=>{if(p.startsWith('/api/'))traffic.push({path:p,query:Object.fromEntries(url.searchParams),method:req.method,status});res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(data));};
 let bytes='';for await(const chunk of req)bytes+=chunk;
 const body=bytes?JSON.parse(bytes):null;
 if(p==='/qa/reset'){reset();return send(true);}
 if(p==='/qa/role'){role=url.searchParams.get('value');return send(true);}
 if(p==='/qa/personal'){denyPersonal=url.searchParams.get('value')==='denied';return send(true);}
 if(p==='/qa/state')return send({role,denyPersonal,traffic,writes,tickets,docs});
 if(p==='/api/delivery-migrated/mobile-work/context')return send({userId:'test-user',staffId:'worker',staffName:'隔离人员',canManage:role==='admin'});
 if(p.startsWith('/api/delivery-migrated/mobile-work')){
  if(denyPersonal&&!p.endsWith('/mobile-work'))return send({message:'仅本人任务可访问'},403);
  return send(p.endsWith('/mobile-work')?[]:{id:tickets[0].id,ticketNo:'SC-OWN',projectName:'本人执行',createdAt:tickets[0].createdAt,tasks:[{id:'construction',label:'施工执行'}],context:tickets[0]});
 }
 if(p==='/api/delivery-migrated/tickets'){
  if(role!=='admin')return send({message:'无权读取全部工单'},403);
  const page=Number(url.searchParams.get('page')||1),size=Number(url.searchParams.get('pageSize')||25);
  const filtered=tickets.filter(t=>(!url.searchParams.get('keyword')||(t.ticketNo+' '+t.title+' '+t.contactName).includes(url.searchParams.get('keyword')))&&(!url.searchParams.get('ticketType')||t.ticketType===url.searchParams.get('ticketType'))&&(!url.searchParams.get('status')||t.status===url.searchParams.get('status')));
  return send({items:filtered.slice((page-1)*size,page*size),total:filtered.length,page,pageSize:size});
 }
 const detail=p.match(/^\/api\/delivery-migrated\/tickets\/([^/]+)(\/info)?$/),fields=p.match(/^\/api\/delivery-migrated\/delivery\/tickets\/([^/]+)\/fields$/);
 if(detail||fields){
  if(role!=='admin')return send({message:'无权编辑全部工单'},403);
  const id=(detail||fields)[1],ticket=tickets.find(t=>t.id===id);
  if(!ticket)return send({message:'不存在'},404);
  if(req.method==='PUT'){
   if(body.revision!==docs[id].revision)return send({message:'工单已被更新，请刷新'},409);
   docs[id].values=readDeliveryFieldValues(body.values);docs[id].revision++;
   ticket.contactName=docs[id].values.parkingContact;writes.push({id,body,method:'PUT'});
  }
  if(req.method==='POST'){Object.assign(ticket,body);writes.push({id,body,method:'POST'});}
  return send(fields?docs[id]:ticket);
 }
 if(p.endsWith('/staffs/options'))return send([]);
 if(p.startsWith('/api/'))return send({items:[]});
 if(p==='/app.js'||p==='/app.css'){res.writeHead(200,{'content-type':p.endsWith('.js')?'text/javascript':'text/css'});return res.end(fs.readFileSync(dir+'/preview'+p));}
 res.writeHead(200,{'content-type':'text/html;charset=utf-8'});res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');
}).listen(5408,'127.0.0.1',()=>console.log('Admin fixture http://127.0.0.1:5408'));
