// Run from the worktree root with node .scratch/debug-visit-records/qa/run.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {build} from 'vite';
import fixtures from '../../../scripts/check-debugging-inspection-service.cjs';
const dir=import.meta.dirname;
const {fixture,now}=fixtures;
const registration=process.argv.includes('--registration');
const workerId='11111111-1111-4111-8111-111111111111', assistantId='33333333-3333-4333-8333-333333333333';
const people=[['worker',workerId],['assistant',assistantId],['other','other-staff']].map(([platformUserId,id])=>({id,platformUserId,name:platformUserId,status:'active',staffType:'internal_engineer'}));
const current=registration?fixture({needConstruction:false,people,state:{appointmentAt:now,departedAt:now,pendingDeparture:{visitId:'qa-trip',point:{longitude:113.1,latitude:23.2,at:now,staffId:workerId,userId:'worker'}},customerToken:'fixture-customer'}}):fixture({debugMode:'onsite',state:{appointmentAt:now},needConstruction:false});
current.fieldDoc.values.assistDebugStaffId=assistantId;
const controller=new fixtures.DebuggingExecutionController(current.service);
let actor='worker';
current.service.reviews={flush:async()=>{},requireReviewer:async user=>{if(user!=='reviewer')throw Error('无审核权限');}};
const response=await build({configFile:false,publicDir:false,logLevel:'error',plugins:[{name:'isolated-platform',enforce:'pre',resolveId(id){if(id.startsWith('@lark-apaas/')||id.endsWith('/amap-checkin')||id.endsWith('/business-ui/user-display'))return path.join(dir,'boundary.tsx').replaceAll('\\','/');}}],resolve:{alias:{'@shared':path.resolve('shared'),'@client':path.resolve('client'),'@':path.resolve('client/src')}},build:{write:false,rollupOptions:{input:path.join(dir,'panel.tsx'),output:{codeSplitting:false}}}});
const js=response.output.find(file=>file.isEntry).code,journey=fs.readFileSync(path.join(dir,registration?'registration.js':'journey.js'),'utf8');
const attachments=new Map();
let fail,done;
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');if(url.pathname.startsWith('/attachment/')){
  if(req.method==='PUT'){const parts=[];for await(const part of req)parts.push(part);attachments.set(url.pathname,Buffer.concat(parts));return res.end();}
  const bytes=attachments.get(url.pathname);res.statusCode=bytes?200:404;return res.end(bytes);
 }
 let text='';for await(const chunk of req)text+=chunk;const body=text?JSON.parse(text):{};
 const send=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json;charset=utf-8'});res.end(JSON.stringify(data));};
 try{
  if(url.pathname==='/api/fixture/result'){done(body);return send(true);}
  if(url.pathname==='/api/fixture/state')return send(await current.get());
  if(url.pathname==='/api/fixture/fail'){fail=body.action;return send(true);}
  if(url.pathname.includes('subsystem-association'))return send({ticketId:'order-1',revision:current.row.deliveryRevision,canEdit:false,selected:current.fieldDoc.subsystems,items:[],hasMore:false});
  if(url.pathname.includes('/debugging/')){
   if(registration){
    const id='order-1', request={userContext:{userId:actor,roles:actor==='manager'?['delivery_manager']:[]}};
    if(url.pathname.endsWith('/makeup'))return send(await controller.makeup(id,body,request));
    if(url.pathname.endsWith('/assist-hours'))return send(await controller.hours(id,body,request));
    if(url.pathname.endsWith('/review-execution'))return send(await controller.reviewExecution(id,request));
    if(url.pathname.endsWith('/review'))return send(await controller.reviewInfo(id,request));
    if(url.pathname.includes('/customer/'))return send(await controller.customer(id,'fixture-customer'));
    if(url.pathname.includes('/manager/'))return actor==='manager'?send(await controller.manager(id,request)):send({message:'无管理权限'},403);
    return send(req.method==='GET'?await controller.get(id,request):await controller.command(id,body,request));
   }
   if(url.pathname.endsWith('/review-execution'))return send((await current.service.reviewInfo('order-1','reviewer')).execution);
   if(url.pathname.endsWith('/review'))return send(await current.service.reviewInfo('order-1','reviewer'));
   if(url.pathname.includes('/manager/'))return send(await current.get('manager',true));
   if(req.method==='GET')return send(await current.get());
   if(fail===body.action){fail=null;throw Error('隔离写入失败');}
   return send(await current.send(body));
  }
  if(url.pathname==='/app.js'||url.pathname==='/journey.js'){res.setHeader('content-type','text/javascript');return res.end(url.pathname==='/app.js'?js:journey);}
  res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script type="module" src="/app.js"></script><script type="module" src="/journey.js"></script>');
 }catch(error){send({message:error.message},error.status??400);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const report=[];
try{
 const modes=registration?[['makeup',390,'worker'],['assistant',320,'assistant'],['hoursReopen',430,'assistant'],['workerReopen',390,'worker'],['pc',1280,'manager'],['review',430,'reviewer'],['other',390,'other']]:[['work',390],['reopened',320],['pc',1280],['review',430]];
 for(const [mode,width,user] of modes){
  actor=user??'worker';
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'debug-visit-qa-'));
  const child=spawn(process.env.HEADLESS_CHROME||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless','--disable-gpu','--no-first-run','--disable-extensions','--disable-background-networking','--no-default-browser-check','--remote-debugging-port=0',`--window-size=${width},850`,`--user-data-dir=${profile}`,`http://127.0.0.1:${server.address().port}/?${mode}`],{stdio:'ignore',windowsHide:true});
  let timer;
  try{const result=await new Promise((resolve,reject)=>{done=resolve;timer=setTimeout(()=>reject(Error('浏览器超时 '+mode)),45000);child.once('error',reject);});report.push({...result,width});if(result.error)throw Error(result.error);console.log('PASS',mode,result.log);}
  finally{clearTimeout(timer);child.kill();}
 }
}finally{fs.writeFileSync(path.join(dir,registration?'../results/03-04-dom-http.json':'../results/03-04-regression-dom-http.json'),JSON.stringify(report,null,2));server.closeAllConnections();server.close();}
