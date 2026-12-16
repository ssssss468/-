const fs=require('fs'),Module=require('module'),assert=require('assert/strict');
const root=require('path').resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const file=root+'/server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.ts';
const m=new Module(file,module);m.paths=Module._nodeModulePaths(root);
class BusinessError extends Error{}
const decorator=()=>()=>{};
const schema={staff:'staff',sysParam:'param',ticket:'ticket',ticketLog:'log',contract:'contract'};
const col=new Proxy({}, {get:(_,key)=>key});
Object.keys(schema).forEach(k=>schema[k]=new Proxy({table:k},{get:(v,k)=>k==='table'?v.table:col[k]}));
m.require=name=>{
 if(name==='@nestjs/common')return {Injectable:decorator,Inject:decorator,BadRequestException:BusinessError,ForbiddenException:BusinessError,ConflictException:BusinessError};
 if(name==='@lark-apaas/fullstack-nestjs-core')return {};
 if(name==='drizzle-orm')return {and:(...v)=>v,or:(...v)=>v,eq:(...v)=>v,sql:(...v)=>v};
 if(name.endsWith('/schema'))return schema;
 if(name.includes('delivery-bot')||name.includes('delivery-fields.service'))return {};
 if(name==='./grid-manager')return {gridManagerId:{}};
 if(name.includes('acceptance-execution'))return {acceptanceCommand:{safeParse:v=>({success:true,data:v})}};
 if(name.includes('delivery-fields'))return {readDeliveryFieldValues:v=>({acceptanceFiles:[],...v})};
 throw Error('Unexpected import '+name);
};
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,file);
const Service=m.exports.AcceptanceExecutionService;
let saved=null,writes=0;const row={ticketType:'delivery',ticketNo:'T1',deliveryRevision:1,currentNode:'construction',status:'pending_construction',deliveryFields:{}};
const db={select:()=>({from(table){const chain={where:()=>chain,then:(resolve,reject)=>Promise.resolve(table===schema.sysParam?(saved?[{paramValue:JSON.stringify(saved)}]:[]):[row]).then(resolve,reject)};return chain;}}),transaction:()=>{writes++;throw Error('unexpected write')},insert:()=>{writes++;throw Error('unexpected write')}};
const service=new Service(db,{get:async()=>({projectName:'项目'})},{},{});
const plan={requirement:'offline_customer',userId:'owner',staffId:'staff1',name:'本人'};
service.plan=async()=>plan;
(async()=>{
 assert.equal((await service.plannedTask('id','owner')).id,'acceptance');
 assert.equal(await service.plannedTask('id','other'),null);
 assert.equal(await service.plannedTask('id',''),null);
 let doc=await service.get('id','owner');assert.equal(doc.started,false);assert.equal(doc.canEdit,false);
 await assert.rejects(service.get('id','other'),/指定验收人员/);
 await assert.rejects(service.command('id',{action:'submit',revision:1,files:[],note:''},'owner'),/尚未进入验收阶段/);
 assert.equal(writes,0);
 saved={...plan,userId:'saved-owner',state:'pending',note:''};
 assert.equal(await service.plannedTask('id','owner'),null);
 assert.equal((await service.plannedTask('id','saved-owner')).complete,false);
 row.currentNode='acceptance';row.status='pending_acceptance';
 doc=await service.get('id','saved-owner');assert.equal(doc.started,true);assert.equal(doc.canEdit,true);
 saved.state='complete';assert.equal((await service.plannedTask('id','saved-owner')).complete,true);
 assert.equal((await service.get('id','saved-owner')).canEdit,false);
 saved=null;service.plan=async()=>null;assert.equal(await service.plannedTask('id','owner'),null);
 // Exercise the real sender with isolated persistence and a recording bot, including old queued online jobs.
 for(const card of ['pending','failed']){
   let job={...plan,requirement:'online',state:'pending',card,attempts:1,note:''};
   const sent=[];const updates=[];
   const notificationDb={
     select:()=>({from:table=>({where:()=>Promise.resolve(table===schema.sysParam?[{paramValue:JSON.stringify(job)}]:[row])})}),
     update:()=>({set:patch=>({where:()=>{
       updates.push(patch);job=JSON.parse(patch.paramValue);return {returning:async()=>[{id:'job'}]};
     }})}),
     insert:()=>({values:async()=>{}}),
   };
   const notificationService=new Service(notificationDb,{}, {associationCard:async (...args)=>{
     sent.push(args);return {message_id:'test-notification'};
   }},{getBatchLarkUserIds:async()=>['test-owner']});
   await notificationService.notify('id');
   assert.equal(updates.length,0);
   assert.equal(sent.length,0);
   assert.equal(job.card,card);
   job={...job,requirement:'offline_customer'};
   await notificationService.notify('id');
   assert.equal(sent.length,1);
   assert.equal(sent[0][0],'test-owner');
   assert.match(sent[0][1].elements[1].actions[0].url,/\/work\/id\?category=acceptance/);
   assert.equal(job.card,'sent');
   assert.equal(job.messageId,'test-notification');
 }
 console.log({onlineNotificationSilent:true,offlineCustomerCardSent:true,ownAcceptanceVisibleBeforeStage:true,unassignedHidden:true,previewWrites:0,prematureSubmitRejected:true,savedAssigneeAuthoritative:true,activeOwnerCanEdit:true,completedReadOnly:true,skippedExcluded:true});
})().catch(e=>{console.error(e);process.exitCode=1});

