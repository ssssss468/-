require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=require('path').resolve(__dirname,'../dist/shared',name.slice(8));return resolve.call(this,name,parent,...rest);};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const {DebugTaskNotificationService}=require('../dist/server/modules/delivery/debug-task-notification.service.js');
const {AcceptanceExecutionService}=require('../dist/server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.js');
const {DebuggingExecutionService}=require('../dist/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.js');
const {mobileTasks}=require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.js');
const {readDeliveryFieldValues,readContractDeliverySource}=require('../dist/shared/delivery-source/delivery-fields.js');
const {debuggingState}=require('../dist/shared/delivery-source/debugging-execution.js');
const id='11111111-1111-4111-8111-111111111111',person='22222222-2222-4222-8222-222222222222';
const now=()=>new Date();
// In-memory transaction fixture; conditions are compiled from the actual Drizzle predicates.
function database(seed={}){
 const data={dly_ticket:[],dly_staff:[],dly_sys_param:[],dly_ticket_log:[],dly_ticket_exec_record:[],...seed};let sequence=0;
 const dialect=new PgDialect();
 const matches=(row,predicate)=>{
  if(!predicate)return true;const q=dialect.sqlToQuery(predicate);
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase());if(row[prop]!==q.params[+m[2]-1])return false;}
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s+LIKE\s+\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase()),pattern=q.params[+m[2]-1];if(!row[prop]?.startsWith(pattern.replace(/%.*$/,'')))return false;}
  return true;
 };
 const db={data};
 db.select=(projection)=>({from:table=>{let predicate,limit=Infinity;const b={where:p=>(predicate=p,b),limit:n=>(limit=n,b),for:()=>b,orderBy:()=>b,then:(ok,no)=>Promise.resolve(data[getTableName(table)].filter(r=>matches(r,predicate)).slice(0,limit).map(r=>projection?Object.fromEntries(Object.entries(projection).map(([k,c])=>[k,r[c.name.replace(/_([a-z])/g,(_,x)=>x.toUpperCase())]])):structuredClone(r))).then(ok,no)};return b;}});
 db.insert=table=>({values:values=>{const run=()=>{const rows=Array.isArray(values)?values:[values];for(const r of rows){const name=getTableName(table);if(r.paramKey&&data[name].some(x=>x.paramKey===r.paramKey))continue;data[name].push({...structuredClone(r),id:r.id||'fixture-'+(++sequence)});}return [];};return{onConflictDoNothing:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}});
 db.update=table=>({set:patch=>({where:predicate=>{const run=()=>{const rows=data[getTableName(table)].filter(r=>matches(r,predicate));for(const row of rows)Object.assign(row,structuredClone(patch));return rows.map(r=>({id:r.id}));};return{returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}})});
 db.transaction=async fn=>{const backup=structuredClone(data);try{return await fn(db);}catch(e){for(const k of Object.keys(data))data[k]=backup[k];throw e;}};
 return db;
}
function fixture({need=false,mode='remote',requirement='online',status='pending_subsystem',node='debugging'}={}){
 const row={id,ticketNo:'SC-UNIT',title:'通知单元夹具（非业务）',ticketType:'delivery',needConstruction:need,dispatchMode:mode,currentNode:node,status,projectId:'project',deliveryRevision:0,deliveryFields:readDeliveryFieldValues({debugStaffId:person,constructionStaffId:need?person:''}),createdBy:'operator',updatedAt:now()};
 const db=database({dly_ticket:[row],dly_staff:[{id:person,name:'夹具执行人',status:'active',platformUserId:'1879439246345450'}]});
 const fields={get:async()=>({values:readDeliveryFieldValues(db.data.dly_ticket[0].deliveryFields),source:readContractDeliverySource({acceptanceRequirement:requirement}),projectName:'夹具项目'}),resolveManager:async()=>({staffId:person})};
 const calls=[],bot={associationCard:async(...args)=>{calls.push(args);return{message_id:'om_fixture'};}};
 const auth={getBatchLarkUserIds:async()=>['lark-fixture']};
 const acceptance=new AcceptanceExecutionService(db,fields,bot,auth);
 return {db,fields,calls,bot,auth,row,acceptance};
}
test('项目关联/待施工两种时点：通知准确个人、具体工单和H5任务，重复调用不重发',async()=>{
 for(const need of [false,true]){const f=fixture({need,node:need?'construction':'debugging',status:need?'pending_construction':'pending_subsystem'}),service=new DebugTaskNotificationService(f.db,f.bot,f.auth);
  await service.queueCurrent(id,'operator');await service.queueCurrent(id,'operator');assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'lark-fixture');assert.equal(f.calls[0][3],'user_id');assert(f.calls[0][1].elements[1].actions[0].url.includes('/'+id+'?category=debugging'));
  assert(mobileTasks(f.row,person).some(t=>t.id==='debugging'));
  if(need)assert.deepEqual(mobileTasks(f.row,person).map(t=>t.id),['briefing','signature','construction','debugging']);
 }
});
test('无需调试不通知；待派单不提前通知；失败有退避且可重试，改派后旧任务取消',async()=>{
 for(const options of [{need:true,mode:'none',node:'construction',status:'pending_construction'},{need:true,node:'construction',status:'pending_dispatch'}]){const f=fixture(options),s=new DebugTaskNotificationService(f.db,f.bot,f.auth);await s.queueCurrent(id,'operator');assert.equal(f.calls.length,0);}
 const f=fixture(),s=new DebugTaskNotificationService(f.db,f.bot,f.auth);let failed=true;f.bot.associationCard=async()=>{if(failed)throw Error('飞书连接失败');return{message_id:'recovered'};};
 await s.queueCurrent(id,'operator');let row=f.db.data.dly_sys_param[0],job=JSON.parse(row.paramValue);assert.equal(job.state,'failed');assert.equal(job.attempts,1);
 failed=false;row.paramValue=JSON.stringify({...job,nextAttemptAt:'2000-01-01'});await s.deliver(id);assert.equal(JSON.parse(row.paramValue).state,'sent');
 const g=fixture(),old=new DebugTaskNotificationService(g.db,g.bot,g.auth);await old.enqueue(g.db,id,person,'operator');g.row.deliveryFields.debugStaffId='33333333-3333-4333-8333-333333333333';await old.deliver(id);assert.equal(g.calls.length,0);assert.equal(JSON.parse(g.db.data.dly_sys_param[0].paramValue).state,'cancelled');
});
test('线上指定苏柳方；客户模板指定四级地址匹配的项目负责人',async()=>{
 const online=fixture();assert.equal((await online.acceptance.plan(id)).userId,'1879439246345450');
 const offline=fixture({requirement:'offline_customer'});offline.db.data.dly_staff[0].platformUserId='grid-user';
 const plan=await offline.acceptance.plan(id);assert.equal(plan.userId,'grid-user');assert.equal(plan.staffId,person);
 for(const requirement of ['none','offline_ours']){const f=fixture({requirement});assert.equal(await f.acceptance.plan(id),null);}
});
test('验收：草稿不推进、必填附件、版本及目录校验、指定人员权限、提交后完成且幂等',async()=>{
 const f=fixture({node:'acceptance',status:'pending_acceptance'}),s=f.acceptance,plan=await s.plan(id);await s.enqueue(f.db,id,plan,'operator');
 await assert.rejects(s.get(id,'other'),/指定验收人员/);
 await assert.rejects(s.command(id,{action:'submit',revision:0,files:[],note:''},plan.userId),/上传验收附件/);
 await s.command(id,{action:'save',revision:0,files:[],note:'草稿'},plan.userId);assert.equal(f.row.status,'pending_acceptance');
 const file={name:'单元夹具.txt',url:'https://example.test/fixture',filePath:'delivery-acceptance/'+id+'/fixture.txt'};
 await assert.rejects(s.command(id,{action:'submit',revision:0,files:[file],note:''},plan.userId),/已更新/);
 await assert.rejects(s.command(id,{action:'submit',revision:1,files:[{...file,filePath:'other-order/file'}],note:''},plan.userId),/本工单/);
 const body={action:'submit',revision:1,files:[file],note:'完成'};await s.command(id,body,plan.userId);assert.equal(f.row.status,'completed');assert(f.row.closedAt);assert.equal(f.row.deliveryFields.acceptanceFiles.length,1);
 await s.command(id,body,plan.userId);assert.equal(f.row.deliveryRevision,2);
 await assert.rejects(s.command(id,{...body,note:'修改'},plan.userId),/已完成/);
});
test('调试完成边界：内部客户回传和外派审核通过才启动验收，审核退回不通知',async()=>{
 for(const branch of ['internal','approve','return']){
  const f=fixture({status:branch==='internal'?'pending_customer_acceptance':'pending_internal_acceptance'});
  const state=debuggingState.parse({receiptAt:now().toISOString(),customerToken:'fixture-token',customerAt:branch==='internal'?null:now().toISOString(),reviewRequired:branch!=='internal'});
  const support={getTicketOrThrow:async()=>f.row,nextExecRecordNo:async()=>'EXR-FIXTURE'};
  const service=new DebuggingExecutionService(f.db,support,f.fields,undefined,f.acceptance);
  service.state=async()=>state;service.actor=async()=>f.db.data.dly_staff[0];
  service.get=async()=>({ticketId:id,revision:f.row.deliveryRevision,status:f.row.status,state,canEdit:true,fields:await f.fields.get(id)});
  if(branch==='internal')await service.customer(id,'fixture-token','1879439246345450');
  else await service.command(id,{action:'review',revision:0,approve:branch==='approve',note:branch==='return'?'退回测试':''},'1879439246345450',true);
  if(branch==='return'){assert.equal(f.row.status,'pending_debugging');assert.equal(f.calls.length,0);}
  else{assert.equal(f.row.currentNode,'acceptance');assert.equal(f.row.status,'pending_acceptance');assert.equal(f.row.handlerStaffId,person);assert.equal(f.calls.length,1);assert(f.calls[0][1].elements[1].actions[0].url.includes('category=acceptance'));}
 }
});
test('协助调试服务商：施工组指派回填并通知个人、仅可查看不可办理、重复提交不重发；转派通知复用调试任务通道且不重复',async()=>{
 const helper='33333333-3333-4333-8333-333333333333',f=fixture();
 f.db.data.dly_staff.push({id:helper,name:'协助执行人',status:'active',platformUserId:'assist-user'});
 f.row.deliveryFields={...f.row.deliveryFields,constructionStaffId:person};
 const support={getTicketOrThrow:async()=>f.row,writeLog:async()=>{},nextExecRecordNo:async()=>'EXR-FIXTURE'};
 const notifications=new DebugTaskNotificationService(f.db,f.bot,f.auth);
 const service=new DebuggingExecutionService(f.db,support,f.fields,undefined,f.acceptance,undefined,notifications);
 const baseGet=f.fields.get;f.fields.get=async()=>({...await baseGet(),subsystems:[],surveyAttachments:[],projectId:'project',projectAddress:null,debugMode:'remote',materialRows:[]});
 await assert.rejects(service.assist(id,{revision:0,staffId:helper},'assist-user'),/仅施工组或管理人员/);
 const info=await service.assist(id,{revision:0,staffId:helper},'1879439246345450');
 assert.equal(f.row.deliveryFields.assistDebugStaffId,helper);assert.equal(f.row.deliveryRevision,1);assert.equal(info.assistDebugStaffName,'协助执行人');
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][3],'user_id');assert(f.calls[0][1].header.title.content.includes('协助调试'));assert(f.calls[0][1].elements[1].actions[0].url.includes('/'+id+'?category=debugging'));
 assert.deepEqual(mobileTasks(f.row,helper).map(t=>t.id),['debugging']);
 await service.assist(id,{revision:1,staffId:helper},'1879439246345450');assert.equal(f.calls.length,1);assert.equal(f.row.deliveryRevision,2);
 assert.equal((await service.get(id,'assist-user')).canEdit,false);
 await assert.rejects(service.command(id,{action:'save',revision:2,draft:{values:{},files:{}}},'assist-user'),/仅本工单调试执行人员可填写/);
 await assert.rejects(service.reassignNotify(id,'assist-user'),/仅施工组或管理人员/);
 await service.reassignNotify(id,'1879439246345450');await service.reassignNotify(id,'1879439246345450');
 assert.equal(f.calls.length,2);assert.equal(f.calls[1][1].header.title.content,'交付工单：您有新的调试任务');
});
