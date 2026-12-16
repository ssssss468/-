import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mock} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'vite';
import fixtures from '../../../scripts/check-debugging-inspection-service.cjs';
import tasks from '../../../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.js';
import support from '../../../dist/server/modules/delivery/legacy/modules/ticket/ticket-support.service.js';
const serializer=support.TicketSupportService.prototype;
const names=new Map();
const dir=import.meta.dirname;
const destination=path.join(dir,'../results/06-dom-http.json');
const cssDir=path.resolve('dist/client/assets');
const css=fs.readFileSync(path.join(cssDir,fs.readdirSync(cssDir).find(f=>/^index-.*\.css$/.test(f))));
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',plugins:[{name:'platform-boundary',enforce:'pre',resolveId(id){if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin')||id.endsWith('/business-ui/user-display'))return path.join(dir,'boundary.tsx').replaceAll('\\','/');}}],resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},build:{write:false,rollupOptions:{input:path.join(dir,'pages-06.tsx'),output:{codeSplitting:false}}}});
const js=bundle.output.find(f=>f.isEntry).code;
const people=[['worker','11111111-1111-4111-8111-111111111111'],['assistant','33333333-3333-4333-8333-333333333333'],['other','other-staff']].map(([platformUserId,id])=>({platformUserId,id,name:platformUserId,status:'active',staffType:'provider_engineer'}));
mock.timers.enable({apis:['Date'],now:new Date('2026-12-15T10:00:00Z')});
const current=fixtures.fixture({debugMode:'onsite',needConstruction:false,people,state:{appointmentAt:fixtures.now}});
Object.assign(current.row,{dispatchMode:'onsite',ticketNo:'QA-06',priority:'normal',projectId:'project-1',title:'逐次记录联验'});
current.fieldDoc.values.assistDebugStaffId=people[1].id;
current.service.reviews={enqueue:async()=>{},flush:async()=>{},requireReviewer:async user=>{if(user!=='reviewer')throw Object.assign(Error('无审核权限'),{status:403});}};
const ctrl=new fixtures.DebuggingExecutionController(current.service);
const files=new Map(),report=[];
let actor,mode,width,complete,fail,traffic,beforeReview;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost'),p=url.pathname;
 const raw=[];for await(const chunk of req)raw.push(chunk);
 const bytes=Buffer.concat(raw);
 const send=(data,status=200)=>{if(p.startsWith('/api/delivery-'))traffic.push([req.method,p,status]);res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(data));};
 try{
  if(p.startsWith('/attachment/')){if(req.method==='PUT'){files.set(p,bytes);return res.end();}res.statusCode=files.has(p)?200:404;return res.end(files.get(p));}
  const body=bytes.length?JSON.parse(bytes.toString()):{};
  const id=current.row.id,reqActor={userContext:{userId:actor,roles:actor==='manager'?['delivery_manager']:[]}};
  if(p==='/api/fixture/result'){complete(body);return send(true);}
  if(p==='/api/fixture/state')return send(await current.get());
  if(p==='/api/fixture/fail'){fail=body.action;return send(true);}
  if(p==='/api/fixture/next-day'){mock.timers.tick(86400000);return send(true);}
  if(p.includes('subsystem-association'))return send({ticketId:id,revision:current.row.deliveryRevision,canEdit:false,selected:current.fieldDoc.subsystems,items:[],hasMore:false});
  const ticket={...current.row,deliveryFields:current.fieldDoc.values,execRecords:current.snapshots.map(r=>serializer.toExecRecord({...r,id:r.recordNo},names)),dispatches:[],logs:[]};
  if(p.includes('/mobile-work')){const list=tasks.mobileTasks(ticket,people.find(a=>a.platformUserId===actor)?.id);const w={id,ticketNo:ticket.ticketNo,context:ticket,tasks:list};if(p.endsWith('mobile-work'))return send(list.length?[w]:[]);return list.length&&mode!=='legacyFallback'?send(w):send({message:'无任务'},403);}
  if(p.endsWith('/archive/staffs'))return send({items:people});
  if(p.endsWith('/briefing/identity'))return send({staffId:people.find(a=>a.platformUserId===actor)?.id});
  if(p==='/api/delivery-migrated/tickets/'+id)return send(ticket);
  if(p.includes('/debugging/')){
   if(p.endsWith('/assist-debug'))return send({ticketId:id,revision:current.row.deliveryRevision,canAssist:false,canReassignNotify:false,options:[]});
   if(p.endsWith('/makeup'))return send(await ctrl.makeup(id,body,reqActor));
   if(p.endsWith('/assist-hours'))return send(await ctrl.hours(id,body,reqActor));
   if(p.endsWith('/review-execution'))return send(await ctrl.reviewExecution(id,reqActor));
   if(p.endsWith('/review'))return send(req.method==='GET'?await ctrl.reviewInfo(id,reqActor):await ctrl.review(id,body,reqActor));
   if(p.includes('/manager/'))return actor==='manager'?send(await ctrl.manager(id,reqActor)):send({message:'无管理权限'},403);
   if(req.method==='GET')return send(await ctrl.get(id,reqActor));
   if(fail===body.action){fail=null;throw Error('隔离写入失败');}
   const doc=await ctrl.command(id,body,reqActor);
   if(fail==='dropAfterSave'&&body.action==='save'){fail=null;traffic.push(['POST',p,'response lost after write']);return res.destroy();}
   return send(doc);
  }
  if(p.startsWith('/api/'))return send({message:p},404);
  if(p==='/style.css'){res.setHeader('content-type','text/css');return res.end(css);}
  if(p==='/app.js'||p==='/journey.js'){res.setHeader('content-type','text/javascript');return res.end(p==='/app.js'?js:fs.readFileSync(path.join(dir,'cross-06.js')));}
  res.setHeader('content-type','text/html;charset=utf-8');res.end(`<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script>window.qaMode=${JSON.stringify(mode)};window.qaWidth=${width}</script><script type="module" src="/app.js"></script><script type="module" src="/journey.js"></script>`);
 }catch(e){send({message:e.message},e.status??400);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'debug-06-'));
const child=spawn(process.env.HEADLESS_CHROME||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-extensions','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore',windowsHide:true});
let ws;
try{
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<150&&!fs.existsSync(portFile);i++)await delay(100);
 const port=fs.readFileSync(portFile,'utf8').split('\n')[0];const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r));
 let seq=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);pending.get(m.id)?.(m);pending.delete(m.id);if(m.method==='Runtime.exceptionThrown')console.error(m.params.exceptionDetails.exception?.description);};
 const cdp=async(method,params={})=>{const id=++seq;const result=new Promise(r=>pending.set(id,r));ws.send(JSON.stringify({id,method,params}));const msg=await result;if(msg.error)throw Error(JSON.stringify(msg.error));};
 await cdp('Runtime.enable');await cdp('Emulation.setTimezoneOverride',{timezoneId:'Asia/Shanghai'});
 const work='/delivery/m/work/order-1?category=debugging&task=debugging',legacy='/delivery/m/tickets/order-1';
 for(const s of [['work','worker',390,work],['hours','assistant',320,work],['reopened','worker',320,work],['legacyRedirect','worker',390,legacy],['legacyFallback','worker',430,legacy],['assistRead','assistant',430,work],['pc','manager',1280,'/delivery/tickets/order-1'],['review','reviewer',430,'/delivery/debugging-review/order-1'],['list','assistant',320,'/delivery/m'],['other','other',390,work],['reject','reviewer',430,'/delivery/debugging-review/order-1'],['resubmit','worker',390,work],['rereview','reviewer',430,'/delivery/debugging-review/order-1']]){
    [mode,actor,width]=s;traffic=[];
  if(mode==='reject'){
   // Seed the prerequisites through service commands so the production review form can be exercised.
   beforeReview=await current.get('manager',true);
   await current.send({action:'sign',longitude:113.1,latitude:23.2});
   const draft=fixtures.completed().draft;
   for(const task of ['inspection','devices','training'])await current.send({action:'task',task,draft});
   await current.send({action:'receipt'});
   await current.service.customer(current.row.id,current.state.customerToken,'fixture-customer');
  }
  if(mode==='rereview')await current.service.customer(current.row.id,current.state.customerToken,'fixture-customer');await cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
  let timer;const result=new Promise((r,j)=>{complete=r;timer=setTimeout(()=>j(Error('timeout '+mode)),40000);});
  try{await cdp('Page.navigate',{url:base+s[3]});const outcome=await result;report.push({mode,actor,width,...outcome,traffic});console.log(mode,outcome.error||outcome.log);if(outcome.error)throw Error(outcome.error);}finally{clearTimeout(timer);}
 }
 const after=await current.get('manager',true);
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 if(!same(after.saves.slice(0,3),beforeReview.saves)||!same(after.assistHours,beforeReview.assistHours)||!same(after.state.visits.slice(0,2),beforeReview.state.visits)||after.saves.length!==4)throw Error('审核后旧历史变化');
 report.push({result:'审核重提后校验前三次完整快照、前两趟打卡补录及全部工时版本完全相同',snapshots:after.saves.map(r=>({summary:r.summary,visitId:r.visitId,at:r.at,done:r.done,actor:r.savedByUserId})),status:after.status});
}finally{fs.writeFileSync(destination,JSON.stringify(report,null,2));ws?.close();child.kill();server.closeAllConnections();server.close();mock.timers.reset();}


