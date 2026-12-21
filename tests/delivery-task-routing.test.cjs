require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=require('path').resolve(__dirname,'../dist/shared',name.slice(8));return resolve.call(this,name,parent,...rest);};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const {DebugTaskNotificationService}=require('../dist/server/modules/delivery/debug-task-notification.service.js');
const {AcceptanceExecutionService}=require('../dist/server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.js');
const {DebuggingExecutionService}=require('../dist/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.js');
const {mobileTasks}=require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.js');
const {MobileWorkController}=require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.controller.js');
const {BriefingService}=require('../dist/server/modules/delivery/legacy/modules/ticket/briefing.service.js');
const {ConstructionExecutionService}=require('../dist/server/modules/delivery/legacy/modules/ticket/construction-execution.service.js');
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
 db.insert=table=>({values:values=>{const run=()=>{const rows=Array.isArray(values)?values:[values];for(const r of rows){const name=getTableName(table);if(r.paramKey&&data[name].some(x=>x.paramKey===r.paramKey))continue;data[name].push({...structuredClone(r),id:r.id||'fixture-'+(++sequence)});}return [];};return{onConflictDoNothing:async()=>run(),onConflictDoUpdate:async({set})=>{const existing=data[getTableName(table)].find(r=>r.paramKey===values.paramKey);if(existing)Object.assign(existing,structuredClone(set));else run();return [];},then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}});
 db.update=table=>({set:patch=>({where:predicate=>{const run=()=>{const rows=data[getTableName(table)].filter(r=>matches(r,predicate));for(const row of rows)Object.assign(row,structuredClone(patch));return rows.map(r=>({id:r.id}));};return{returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}})});
 db.transaction=async fn=>{const backup=structuredClone(data);try{return await fn(db);}catch(e){for(const k of Object.keys(data))data[k]=backup[k];throw e;}};
 return db;
}
function fixture({need=false,mode='remote',requirement='online',status='pending_subsystem',node='debugging'}={}){
 const row={id,ticketNo:'SC-UNIT',title:'通知单元夹具（非业务）',ticketType:'delivery',needConstruction:need,dispatchMode:mode,currentNode:node,status,projectId:'project',deliveryRevision:0,deliveryFields:readDeliveryFieldValues({debugStaffId:person,constructionStaffId:need?person:'',subsystemIds:['base:recFixture'],operatorInfo:'运营方/管理方'}),createdBy:'operator',updatedAt:now()};
 const db=database({dly_ticket:[row],dly_staff:[{id:person,name:'夹具执行人',status:'active',platformUserId:'1879439246345450'}]});
 const fields={get:async()=>({values:readDeliveryFieldValues(db.data.dly_ticket[0].deliveryFields),source:readContractDeliverySource({acceptanceRequirement:requirement}),projectName:'夹具项目'}),resolveManager:async()=>({staffId:person})};
 const calls=[],bot={associationCard:async(...args)=>{calls.push(args);return{message_id:'om_fixture'};}};
 const auth={getBatchLarkUserIds:async()=>['lark-fixture']};
const acceptance=new AcceptanceExecutionService(db,fields,bot,auth,{progress:async()=>{},deliver:async()=>{}});
 return {db,fields,calls,bot,auth,row,acceptance};
}
test('项目关联/待施工两种时点：通知准确个人、具体工单和H5任务，重复调用不重发',async()=>{
 for(const need of [false,true]){const f=fixture({need,node:need?'construction':'debugging',status:need?'pending_construction':'pending_subsystem'}),service=new DebugTaskNotificationService(f.db,f.bot,f.auth);
  await service.queueCurrent(id,'operator');await service.queueCurrent(id,'operator');assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'lark-fixture');assert.equal(f.calls[0][3],'user_id');
  const [button] = f.calls[0][1].elements.find(element => element.tag === 'action').actions;
  assert.equal(button.tag, 'button');
  assert.equal(button.text.content, '查看执行工单');
  assert.equal(button.url, 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/'+id+'?category=debugging&task=debugging');
  assert(mobileTasks(f.row,person).some(t=>t.id==='debugging'));
  assert.deepEqual(mobileTasks(f.row,person).map(t=>t.id),need?['construction','debugging']:['debugging']);
  if(need){
   f.row.constructionExecution={briefing:{submittedAt:now().toISOString()}};
   assert.deepEqual(mobileTasks(f.row,person).map(t=>t.id),['signature','construction','debugging']);
  }
 }
});
test('移动工单详情：调试本人可查看资料，施工任务只对本工单施工人开放', async () => {
 const worker='33333333-3333-4333-8333-333333333333';
 const f=fixture({need:true,node:'construction',status:'pending_construction'});
 f.row.createdAt=now();
 f.row.handlerStaffId=worker;
 f.row.contactPhone='020-12345678';
 f.row.serviceAddress='夹具旧地址';
 f.row.deliveryFields=readDeliveryFieldValues({
  debugStaffId:person,
  constructionStaffId:worker,
  parkingContact:'夹具联系人',
  serviceAddress:'夹具现场地址',
  constructionChecklistUrl:'https://example.test/checklist',
  constructionProjectList:'夹具施工交底资料',
  debugProjectList:'夹具调试交底资料',
 });
 const briefingFile={name:'交底文档.pdf',url:'https://example.test/briefing.pdf',filePath:'briefing/internal-path'};
 f.row.constructionExecution={
  briefing:{submittedAt:'2026-12-15T09:00:00+08:00',files:[briefingFile]},
  draft:{files:{panorama:[{...briefingFile,name:'施工草稿照片.jpg'}]}},
  customerToken:'private-token',
 };
 f.db.data.dly_staff.push({id:worker,name:'夹具施工人',status:'active',platformUserId:'construction-user'});
 f.fields.get=async()=>({
  values:readDeliveryFieldValues(f.row.deliveryFields),
  source:readContractDeliverySource({acceptanceRequirement:'online'}),
  projectName:'夹具项目',projectManagerName:'夹具网格员',needConstruction:true,debugMode:'remote',
  subsystems:[{name:'夹具门禁'}],
 });
 const support={
  getTicketOrThrow:async()=>f.row,
  loadStaffNames:async ids=>new Map(f.db.data.dly_staff.filter(staff=>ids.includes(staff.id)).map(staff=>[staff.id,staff.name])),
 };
 const briefing=new BriefingService(f.db,support,f.fields);
 const construction=new ConstructionExecutionService(f.db,support,f.fields,briefing,f.acceptance);
 const trainingFile={name:'已提交培训记录.pdf',url:'https://example.test/training.pdf',filePath:'debugging/internal-path'};
 const debugging={state:async()=>debuggingState.parse({
  done:['training'],
  draft:{files:{training:[trainingFile],debugInspection:[{...trainingFile,name:'调试草稿照片.jpg'}]}},
  customerToken:'private-debug-token',
 })};
 const controller=new MobileWorkController(f.db,briefing,support,f.fields,{plannedTask:async()=>null},debugging,{permissionsForStaff:async()=>new Set()});
 const request=userId=>({userContext:{userId}});
 const debugUser=request('1879439246345450');
 const detail=await controller.detail(id,debugUser);
 assert.deepEqual(detail.tasks.map(task=>task.id),['debugging']);
 assert.equal(detail.projectName,'夹具项目');
 assert.equal(detail.serviceAddress,'夹具现场地址');
 assert.equal(detail.context.currentNode,'construction');
 assert.equal(detail.context.status,'pending_construction');
 assert.equal(detail.info.parkingContact,'夹具联系人');
 assert.equal(detail.info.parkingContactPhone,'020-12345678');
 assert.equal(detail.info.constructionStaffName,'夹具施工人');
 assert.equal(detail.info.debugStaffName,'夹具执行人');
 assert.equal(detail.info.constructionChecklistUrl,'https://example.test/checklist');
 assert.equal(detail.info.constructionProjectList,'夹具施工交底资料');
 assert.equal(detail.info.debugProjectList,'夹具调试交底资料');
 assert.equal(detail.info.debugRequirement,'需调试');
 assert.equal(detail.info.acceptanceRequirement,'线上验收');
 assert.deepEqual(detail.info.subsystems,['夹具门禁']);
 assert.deepEqual(detail.info.records.map(record=>[record.label,record.files]),[
  ['项目交底',[{name:briefingFile.name,url:briefingFile.url}]],
  ['客户培训已提交',[{name:trainingFile.name,url:trainingFile.url}]],
 ]);
 assert.doesNotMatch(JSON.stringify(detail),/草稿照片|private-token|private-debug-token|internal-path/);
 await assert.rejects(controller.detail(id,request('unrelated-user')),{status:403});
 await assert.rejects(construction.command(id,{},debugUser.userContext.userId),/仅本工单施工人员可办理施工任务/);
 const workerDetail=await controller.detail(id,request('construction-user'));
 assert.deepEqual(workerDetail.tasks.map(task=>task.id),['signature','construction']);
 assert.deepEqual(workerDetail.info.records.map(record=>record.label),['项目交底']);
 f.row.deliveryFields.constructionStaffId=person;
 assert.deepEqual((await controller.detail(id,debugUser)).tasks.map(task=>task.id),['signature','construction','debugging']);
 assert.equal((await briefing.get(id,debugUser.userContext.userId)).canConstruct,true);

 // 进入调试节点时，兼容的调试 handler 绝不能被施工接口当作施工人。
 f.row.deliveryFields.constructionStaffId='';
 f.row.handlerStaffId=person;
 f.row.currentNode='debugging';
 await assert.rejects(construction.command(id,{},debugUser.userContext.userId),/仅本工单施工人员可办理施工任务/);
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
test('施工转派通知只认当前施工服务商，不受调试服务商影响',async()=>{
 const worker='33333333-3333-4333-8333-333333333333';
 const f=fixture({need:true,node:'construction',status:'pending_construction'});
 f.row.handlerStaffId=worker;
 f.row.deliveryFields=readDeliveryFieldValues({debugStaffId:person,constructionStaffId:worker,assistDebugStaffId:person});
 f.db.data.dly_staff.push({id:worker,name:'夹具施工人',status:'active',platformUserId:'construction-user'});
 f.auth.getBatchLarkUserIds=async ids=>ids.includes('construction-user')?['construction-lark']:['debug-lark'];
 const s=new DebugTaskNotificationService(f.db,f.bot,f.auth);
 await s.enqueueConstructionTransfer(f.db,id,worker,'operator',0);
 await s.deliver(id);
 assert.equal(f.calls.length,1);
 assert.equal(f.calls[0][0],'construction-lark');
 assert.equal(f.calls[0][3],'user_id');
 assert.match(f.calls[0][1].header.title.content,/施工任务已转派给您/);
 assert.equal(JSON.parse(f.db.data.dly_sys_param[0].paramValue).state,'sent');
});
test('线上验收新旧待办均不发卡，失败旧任务也不重发；线下客户模板通知照常',async()=>{
 for(const card of ['pending','failed','sending']){
  const f=fixture({node:'acceptance',status:'pending_acceptance'});
  const plan=await f.acceptance.plan(id);
  await f.acceptance.enqueue(f.db,id,plan,'operator');
  const saved=f.db.data.dly_sys_param[0];
  saved.paramValue=JSON.stringify({...JSON.parse(saved.paramValue),card,attempts:card==='failed'?2:0});
  const before=saved.paramValue;
  f.auth.getBatchLarkUserIds=async()=>{throw Error('线上不应查询收件人');};
  await f.acceptance.notify(id);
  await f.acceptance.retryPending();
  assert.equal(f.calls.length,0);
  assert.equal(saved.paramValue,before);
  assert.equal((await f.acceptance.get(id,plan.userId)).canEdit,true);
 }
 const f=fixture({requirement:'offline_customer',node:'acceptance',status:'pending_acceptance'});
 const plan=await f.acceptance.plan(id);
 await f.acceptance.enqueue(f.db,id,plan,'operator');
 await f.acceptance.notify(id);
 assert.equal(f.calls.length,1);
 assert.equal(JSON.parse(f.db.data.dly_sys_param[0].paramValue).card,'sent');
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
 await assert.rejects(s.command(id,{...body,note:'修改'},plan.userId),/已更新/);
});
test('验收提交后本人可暂存修改再提交，原正式附件与完成时间保留，历史可追溯',async()=>{
 for(const requirement of ['online','offline_customer']){
  const f=fixture({requirement,node:'acceptance',status:'pending_acceptance'}),s=f.acceptance,plan=await s.plan(id);
  await s.enqueue(f.db,id,plan,'operator');
  const original={name:'首次.pdf',url:'https://example.test/first.pdf',filePath:'delivery-acceptance/'+id+'/first.pdf'};
  const replacement={name:'补传.pdf',url:'https://example.test/second.pdf',filePath:'delivery-acceptance/'+id+'/second.pdf'};
  const first=await s.command(id,{action:'submit',revision:0,files:[original],note:'首次提交'},plan.userId);
  assert.equal(first.canEdit,true);assert.equal(first.canSubmit,true);
  const closed=f.row.closedAt.getTime(),accepted=f.row.acceptAt.getTime();
  const saved=await s.command(id,{action:'save',revision:1,files:[replacement],note:'修订草稿'},plan.userId);
  assert.equal(saved.state,'complete');assert.equal(saved.hasDraft,true);
  assert.deepEqual(saved.files,[replacement]);
  assert.deepEqual(f.row.deliveryFields.acceptanceFiles,[original],'暂存不替换正式附件');
  const managerView=await s.get(id,'other',true);
  assert.deepEqual(managerView.files,[original]);assert.equal(managerView.note,'首次提交');assert.equal(managerView.hasDraft,false);
  assert.equal(f.row.closedAt.getTime(),closed);assert.equal(f.row.acceptAt.getTime(),accepted);
  const reopened=await s.get(id,plan.userId);
  assert.equal(reopened.note,'修订草稿');assert.equal(reopened.revision,2);
  const second=await s.command(id,{action:'submit',revision:2,files:[replacement],note:'补充后再次提交'},plan.userId);
  assert.equal(second.hasDraft,false);assert.equal(second.state,'complete');assert.equal(second.revision,3);
  assert.deepEqual(f.row.deliveryFields.acceptanceFiles,[replacement]);
  assert.equal(f.row.status,'completed');assert.equal(f.row.closedAt.getTime(),closed);assert.equal(f.row.acceptAt.getTime(),accepted);
  assert.equal(second.submissionHistory.length,1);assert.deepEqual(second.submissionHistory[0].files,[original]);
  assert.equal(second.submissionHistory[0].note,'首次提交');
  assert.equal(second.submissionHistory[0].submittedAt,first.submittedAt);
  await s.command(id,{action:'submit',revision:2,files:[replacement],note:'补充后再次提交'},plan.userId);
  assert.equal(f.row.deliveryRevision,3);assert.equal((await s.get(id,plan.userId)).submissionHistory.length,1);
  assert.equal(f.calls.length,0);
 }
});
test('已完成验收保留本人权限、并发版本、必填附件与本单目录校验',async()=>{
 const f=fixture({node:'acceptance',status:'pending_acceptance'}),s=f.acceptance,plan=await s.plan(id);
 await s.enqueue(f.db,id,plan,'operator');
 const file={name:'原件.pdf',url:'https://example.test/first.pdf',filePath:'delivery-acceptance/'+id+'/first.pdf'};
 await s.command(id,{action:'submit',revision:0,files:[file],note:'首次'},plan.userId);
 await assert.rejects(s.command(id,{action:'save',revision:1,files:[file],note:'越权'},'other'),/指定验收人员/);
 const manager=await s.get(id,'other',true);assert.equal(manager.canEdit,false);assert.equal(manager.canSubmit,false);
 await assert.rejects(s.command(id,{action:'submit',revision:1,files:[],note:''},plan.userId),/上传验收附件/);
 await assert.rejects(s.command(id,{action:'save',revision:1,files:[{...file,filePath:'delivery-acceptance/other/file'}],note:''},plan.userId),/本工单/);
 await assert.rejects(s.command(id,{action:'save',revision:0,files:[file],note:'旧版本'},plan.userId),/已更新/);
 assert.equal(f.row.deliveryRevision,1);assert.deepEqual(f.row.deliveryFields.acceptanceFiles,[file]);
 for(const [node,status]of [['acceptance','cancelled'],['acceptance','closed'],['debugging','completed']]){
  f.row.currentNode=node;f.row.status=status;
  assert.equal((await s.get(id,plan.userId)).canEdit,false);
  await assert.rejects(s.command(id,{action:'save',revision:1,files:[file],note:'禁止'},plan.userId),/不可办理/);
 }
});
test('验收再次提交时工单取消或任务改派，事务回滚且不覆盖历史和正式附件',async()=>{
 for(const race of ['cancel','reassign']){
  const f=fixture({node:'acceptance',status:'pending_acceptance'}),s=f.acceptance,plan=await s.plan(id);
  await s.enqueue(f.db,id,plan,'operator');
  const file={name:'正式.pdf',url:'https://example.test/first.pdf',filePath:'delivery-acceptance/'+id+'/first.pdf'};
  await s.command(id,{action:'submit',revision:0,files:[file],note:'正式'},plan.userId);
  const transaction=f.db.transaction;
  f.db.transaction=async fn=>{
   if(race==='cancel')f.db.data.dly_ticket[0].status='cancelled';
   else{
    const job=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-acceptance-task:'+id);
    job.paramValue=JSON.stringify({...JSON.parse(job.paramValue),userId:'new-assignee'});
   }
   return transaction(fn);
  };
  await assert.rejects(s.command(id,{action:'submit',revision:1,files:[{...file,name:'不应覆盖.pdf'}],note:'不应覆盖'},plan.userId),/已流转|已更新/);
  assert.deepEqual(f.db.data.dly_ticket[0].deliveryFields.acceptanceFiles,[file]);
  assert.equal(f.db.data.dly_ticket[0].deliveryRevision,1);
  assert.equal(f.db.data.dly_ticket_log.filter(row=>row.action==='delivery_acceptance_submit').length,1);
  const job=JSON.parse(f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-acceptance-task:'+id).paramValue);
  assert.equal(job.note,'正式');assert.equal(job.submissionHistory?.length??0,0);
 }
});
test('调试期间指定验收人提前暂存，阶段流转保留附件备注且只有验收阶段可提交',async()=>{
 for(const requirement of ['online','offline_customer']){
  const f=fixture({requirement,node:'debugging',status:'pending_debugging'}),s=f.acceptance,plan=await s.plan(id);
  const file={name:'提前验收.pdf',url:'https://example.test/early.pdf',filePath:'delivery-acceptance/'+id+'/early.pdf'};
  const body={action:'save',revision:0,files:[file],note:'提前准备'};
  assert.equal((await s.get(id,plan.userId)).canEdit,true);
  assert.equal((await s.get(id,plan.userId)).canSubmit,false);
  await assert.rejects(s.command(id,{...body,action:'submit'},plan.userId),/尚未进入验收阶段/);
  await assert.rejects(s.command(id,body,'other'),/指定验收人员/);
  await assert.rejects(s.command(id,{...body,files:[{...file,filePath:'other/file'}]},plan.userId),/本工单/);
  await s.command(id,body,plan.userId);
  assert.equal(f.row.currentNode,'debugging');assert.equal(f.row.status,'pending_debugging');
  assert.equal(f.calls.length,0);assert.equal(f.db.data.dly_sys_param.some(row=>row.paramKey.startsWith('delivery-acceptance-task:')),false);
  const reopened=await s.get(id,plan.userId);assert.deepEqual(reopened.files,[file]);assert.equal(reopened.note,'提前准备');assert.equal(reopened.started,false);
  await assert.rejects(s.command(id,body,plan.userId),/已更新/);
  await s.enqueue(f.db,id,plan,'operator');f.row.currentNode='acceptance';f.row.status='pending_acceptance';
  const active=await s.get(id,plan.userId);assert.equal(active.note,'提前准备');assert.deepEqual(active.files,[file]);assert.equal(active.canSubmit,true);
  await s.command(id,{...body,action:'submit',revision:f.row.deliveryRevision},plan.userId);
  assert.equal(f.row.status,'completed');
 }
 for(const status of ['cancelled','completed','closed']){
  const f=fixture({node:'debugging',status});assert.equal((await f.acceptance.get(id,'1879439246345450')).canEdit,false);
 }
});
test('调试完成边界：内部客户回传和外派审核通过才启动验收，审核退回不通知',async()=>{
 for(const branch of ['internal','approve','return']){
  // Notification assertions exercise the customer template branch; online acceptance never pushes cards.
  const f=fixture({requirement:'offline_customer',status:branch==='internal'?'pending_customer_acceptance':'pending_internal_acceptance'});
  const state=debuggingState.parse({receiptAt:now().toISOString(),customerToken:'fixture-token',customerAt:branch==='internal'?null:now().toISOString(),reviewRequired:branch!=='internal'});
  const support={getTicketOrThrow:async()=>f.row,nextExecRecordNo:async()=>'EXR-FIXTURE'};
  const service=new DebuggingExecutionService(f.db,support,f.fields);
  service.state=async()=>state;service.actor=async()=>f.db.data.dly_staff[0];
  service.get=async()=>({ticketId:id,revision:f.row.deliveryRevision,status:f.row.status,state,canEdit:true,fields:await f.fields.get(id)});
  if(branch==='internal')await service.customer(id,'fixture-token','1879439246345450');
  else await service.command(id,{action:'review',revision:0,approve:branch==='approve',note:branch==='return'?'退回测试':''},'1879439246345450',true);
  if(branch==='return'){assert.equal(f.row.status,'pending_debugging');assert.equal(f.calls.length,0);}
  else{assert.equal(f.row.currentNode,'acceptance');assert.equal(f.row.status,'pending_acceptance');assert.equal(f.row.handlerStaffId,person);assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],'lark-fixture');assert.equal((await f.acceptance.get(id,'1879439246345450')).canEdit,true);}
 }
});
test('协助调试服务商：每次明确提交均发新卡，同人和原调试人员均发送，旧版本拒绝；协助只读、转派补发保持独立',async()=>{
 const helper='33333333-3333-4333-8333-333333333333',f=fixture();
 f.db.data.dly_staff.push({id:helper,name:'协助执行人',status:'active',platformUserId:'assist-user'});
 f.row.deliveryFields={...f.row.deliveryFields,constructionStaffId:person};
 const support={getTicketOrThrow:async()=>f.row,writeLog:async()=>{},nextExecRecordNo:async()=>'EXR-FIXTURE'};
 const notifications=new DebugTaskNotificationService(f.db,f.bot,f.auth);
 const service=new DebuggingExecutionService(f.db,support,f.fields,undefined,undefined,f.acceptance,undefined,notifications);
 const baseGet=f.fields.get;f.fields.get=async()=>({...await baseGet(),subsystems:[],surveyAttachments:[],projectId:'project',projectAddress:null,debugMode:'remote',materialRows:[]});
 // 用户2026-12-14决定：协助派单不做权限管控，非施工组、非管理人员（此处为协助调试服务商本人）也可指派。
 const info=await service.assist(id,{revision:0,staffId:helper},'assist-user');
 assert.equal(info.canAssist,true);assert.equal(f.row.deliveryFields.assistDebugStaffId,helper);assert.equal(f.row.deliveryRevision,1);assert.equal(info.assistDebugStaffName,'协助执行人');
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][3],'user_id');assert(f.calls[0][1].header.title.content.includes('协助调试'));assert(f.calls[0][1].elements[1].actions[0].url.includes('/'+id+'?category=debugging'));
 assert.deepEqual(mobileTasks(f.row,helper).map(t=>t.id),['debugging']);
 await service.assist(id,{revision:1,staffId:helper},'1879439246345450');assert.equal(f.calls.length,2);assert.equal(f.row.deliveryRevision,2);
 assert.notEqual(f.calls[0][2],f.calls[1][2]);
 await assert.rejects(service.assist(id,{revision:1,staffId:helper},'1879439246345450'),/工单已更新/);
 assert.equal(f.calls.length,2);
 assert.equal((await service.get(id,'assist-user')).canEdit,false);
 await assert.rejects(service.command(id,{action:'save',revision:2,draft:{values:{},files:{}}},'assist-user'),/仅本工单调试执行人员可填写/);
 await assert.rejects(service.reassignNotify(id,'assist-user'),/仅施工组或管理人员/);
 await service.reassignNotify(id,'1879439246345450');assert.equal(f.calls.length,3);assert.equal(f.calls[2][1].header.title.content,'交付工单：您有新的调试任务');
 await service.reassignNotify(id,'1879439246345450');assert.equal(f.calls.length,4);assert.equal(f.calls[3][1].header.title.content,'交付工单：您有新的调试任务');assert.notEqual(f.calls[3][2],f.calls[2][2]);
 for(const revision of [2,3]){
  await service.assist(id,{revision,staffId:person},'1879439246345450');
  assert.equal(f.calls.length,revision+3);
  assert(f.calls.at(-1)[1].header.title.content.includes('协助调试'));
 }
 assert.equal(new Set(f.calls.map(call=>call[2])).size,6);
 assert.equal(f.db.data.dly_sys_param.filter(row=>row.paramKey.includes(':assist:')).length,4);
 await notifications.deliver(id);assert.equal(f.calls.length,6);
 assert.equal(f.row.deliveryFields.debugStaffId,person);
});
test('派单面板权限：协助派单人人可用；转派通知仅管理人员或本工单施工服务商（与后端拒绝条件一致）',async()=>{
 const helper='33333333-3333-4333-8333-333333333333',f=fixture();
 f.db.data.dly_staff.push({id:helper,name:'协助执行人',status:'active',platformUserId:'assist-user'});
 const support={getTicketOrThrow:async()=>f.row,writeLog:async()=>{}},service=new DebuggingExecutionService(f.db,support,f.fields);
 const check=async(user,manager,expected)=>{const info=await service.assistInfo(id,user,manager);assert.equal(info.canAssist,true);assert.equal(info.canReassignNotify,expected);
  if(expected){f.row.deliveryFields={...f.row.deliveryFields,debugStaffId:person};let sent=false;const n=new DebugTaskNotificationService(f.db,f.bot,f.auth);service.debugNotifications=n;n.queueResend=async()=>{sent=true;return 'queued';};await service.reassignNotify(id,user,manager);assert.equal(sent,true);}
  else await assert.rejects(service.reassignNotify(id,user,manager),/仅施工组或管理人员/);};
 // 调试服务商本人（未担任本工单施工服务商）：可协助派单，不可触发转派通知
 await check('1879439246345450',false,false);
 // 协助调试服务商：可协助派单，不可触发转派通知
 await check('assist-user',false,false);
 // 管理人员：两者都可以
 await check('assist-user',true,true);
 // 施工服务商本人：两者都可以
 f.row.deliveryFields={...f.row.deliveryFields,constructionStaffId:person};await check('1879439246345450',false,true);
});
test('调试转派通知补发：首次排队、已发送后重新排队且uuid不同、待发送/失败中不重复排队、首次uuid与历史一致',async()=>{
 const {createHash}=require('node:crypto'),f=fixture(),s=new DebugTaskNotificationService(f.db,f.bot,f.auth),paramKey='delivery-debug-notification:'+id+':'+person;
 const uuid=(seq)=>'debug-'+createHash('sha256').update(seq?paramKey+':'+seq:paramKey).digest('hex').slice(0,32);
 assert.equal(await s.queueResend(id,'operator'),'queued');assert.equal(f.calls.length,1);assert.equal(f.calls[0][2],uuid(0));
 assert.equal(f.db.data.dly_sys_param.length,1);const row=f.db.data.dly_sys_param[0];let job=JSON.parse(row.paramValue);assert.equal(job.state,'sent');assert.equal(job.seq,undefined);
 // 已发送：再次点击转派通知 → 同一条记录重新排队并发送，序号+1，uuid 与首次不同
 assert.equal(await s.queueResend(id,'operator'),'resent');assert.equal(f.calls.length,2);
 job=JSON.parse(row.paramValue);assert.equal(job.state,'sent');assert.equal(job.seq,1);assert.equal(job.attempts,0);assert.equal(f.db.data.dly_sys_param.length,1);
 assert.notEqual(f.calls[1][2],f.calls[0][2]);assert.equal(f.calls[1][2],uuid(1));
 // 待发送中：交给原有重试机制，不重复排队
 row.paramValue=JSON.stringify({...job,state:'pending',attempts:0,nextAttemptAt:new Date(Date.now()+3600000).toISOString()});
 assert.equal(await s.queueResend(id,'operator'),'skipped');assert.equal(f.calls.length,2);assert.equal(JSON.parse(row.paramValue).state,'pending');assert.equal(JSON.parse(row.paramValue).seq,1);
 // 失败重试中：同样不重复排队
 row.paramValue=JSON.stringify({...job,state:'failed',attempts:2});assert.equal(await s.queueResend(id,'operator'),'skipped');assert.equal(f.calls.length,2);assert.equal(JSON.parse(row.paramValue).state,'failed');
 // 已取消：可补发；旧记录若为协助通知，补发按调试任务通知发送（不带 assist）
 row.paramValue=JSON.stringify({...job,state:'cancelled',kind:'assist',seq:1});assert.equal(await s.queueResend(id,'operator'),'resent');assert.equal(f.calls.length,3);
 job=JSON.parse(row.paramValue);assert.equal(job.kind,undefined);assert.equal(job.seq,2);assert.equal(f.calls[2][2],uuid(2));assert.equal(f.calls[2][1].header.title.content,'交付工单：您有新的调试任务');
 // 补发沿用人员校验：调试服务商停用后取消不发
 row.paramValue=JSON.stringify({...job,state:'sent'});f.db.data.dly_staff[0].status='inactive';
 assert.equal(await s.queueResend(id,'operator'),'resent');assert.equal(f.calls.length,3);assert.equal(JSON.parse(row.paramValue).state,'cancelled');
 // 仍只有一条记录：queueCurrent 的既有去重键未被改变
 assert.equal(f.db.data.dly_sys_param[0].paramKey,paramKey);await s.queueCurrent(id,'operator');assert.equal(f.calls.length,3);
});

for (const node of ['construction', 'debugging']) {
 test(node + ' 到场时间更正保留原始记录和历史，按权限、版本及到访锁定，不推进或重发', async () => {
  const { ConstructionExecutionService } = require('../dist/server/modules/delivery/legacy/modules/ticket/construction-execution.service.js');
  const { BriefingService } = require('../dist/server/modules/delivery/legacy/modules/ticket/briefing.service.js');
  const f = fixture({ need:true, mode:'onsite', node, status:'in_progress' });
  const row = f.row, user = f.db.data.dly_staff[0].platformUserId;
  const support = {getTicketOrThrow:async()=>row,nextExecRecordNo:async()=>'FIXTURE'};
  const fields = {get:async()=>({...await f.fields.get(), debugMode:'onsite', subsystems:[],surveyAttachments:[]})};
  const service = node === 'construction'
    ? new ConstructionExecutionService(f.db,support,fields,new BriefingService(f.db,support,fields),f.acceptance,{parse:async()=>({items:[],error:'到场时间夹具不提供预算清单'})})
    : new DebuggingExecutionService(f.db,support,fields);
  const recordedAt='2026-12-10T01:23:00.000Z', first='2026-12-09T23:45:00.000Z', second='2026-12-10T01:00:00.000Z';
  const point={longitude:113.1,latitude:23.03,address:'测试路'};
  const signFile={name:'sign.jpg',url:'https://test.invalid/sign.jpg',filePath:'debugging/'+id+'/sign.jpg'};
  const visit={...point,at:recordedAt,userId:user,staffId:person,signFile,outAt:'2026-12-10T02:00:00Z',outFile:null};
  const later={...visit,at:'2026-12-11T02:00:00Z',outAt:null};
  row.constructionExecution={signIn:{...point,time:recordedAt}};
  row.checkinAt=new Date(recordedAt);
  row.appointmentAt=new Date(first);
  const snapshots=f.db.data.dly_ticket_exec_record;
  const latest=()=>snapshots.at(-1).executionPayload.debugging;
  if(node==='debugging'){
    snapshots.push({executionPayload:{debugging:{visits:[visit,later]}}});
    // The fixture does not sort SQL results. Read the last appended snapshot.
    service.state=async()=>debuggingState.parse(latest());
  }
  const command=(arrivalAt,overrides={},who=user)=>service.command(id,{
    action:'correctArrival',recordedAt,visitIndex:0,arrivalAt,revision:row.deliveryRevision,...overrides
  },who);
  await assert.rejects(command(first,{},'outsider'),/仅本工单/);
  await assert.rejects(command(first,{visitIndex:1}),/不匹配/);
  await assert.rejects(command('2026-02-30T01:00:00.000Z'));
  assert.equal(row.deliveryRevision,0);
  const baseTransaction=f.db.transaction;
  f.db.transaction=async run=>baseTransaction(async tx=>{await run(tx);throw Error('transaction aborted');});
  await assert.rejects(command(first),/transaction aborted/);
  assert.equal(f.db.data.dly_ticket[0].deliveryRevision,0);
  assert.equal(f.db.data.dly_ticket_exec_record.length,node==='debugging'?1:0);
  assert.equal(f.db.data.dly_ticket_log.length,0);
  // Restore fixture references after rollback replaced the in-memory table arrays.
  Object.assign(row,f.db.data.dly_ticket[0]);f.db.data.dly_ticket[0]=row;
  snapshots.splice(0,snapshots.length,...f.db.data.dly_ticket_exec_record);
  f.db.data.dly_ticket_exec_record=snapshots;
  f.db.transaction=baseTransaction;
  await command(first);
  await command(first);
  assert.equal(row.deliveryRevision,1);
  await assert.rejects(command(second,{revision:0}),/更新/);
  await command(second);
  const doc=await service.get(id,user);
  const history=node==='construction'?doc.state.arrivalHistory:doc.state.visits[0].arrivalHistory;
  assert.deepEqual(history.map(h=>[h.recordedAt,h.previous,h.arrivalAt,h.operatorId]),[
    [recordedAt,recordedAt,first,user],[recordedAt,first,second,user]]);
  assert(history.every(h=>Number.isFinite(Date.parse(h.changedAt))));
  assert.equal(row.deliveryRevision,2);
  assert.equal(row.checkinAt.toISOString(),recordedAt);
  assert.equal(row.appointmentAt.toISOString(),first);
  assert.deepEqual(row.constructionExecution.signIn,{...point,time:recordedAt});
  assert.equal(row.status,'in_progress');
  assert.equal(f.calls.length,0);
  if(node==='construction'){
    row.constructionExecution.submittedAt=second;
    await assert.rejects(command(first),/已提交/);
    row.constructionExecution.submittedAt=null;
    row.constructionExecution.review={result:'rejected'};
  }else{
    assert.deepEqual(doc.state.visits[1],{...later,departedAt:null});
    assert.equal(doc.state.visits[0].at,recordedAt);
    assert.deepEqual(doc.state.visits[0].signFile,signFile);
    latest().receiptAt=second;
    await assert.rejects(command(first),/已提交/);
    latest().receiptAt=null;
    latest().reviewResult='returned';
  }
  await assert.rejects(command(first),/已提交/);
  assert.equal(row.deliveryRevision,2);
 });
}

test('协助指派放开未关联项目和待派单，未齐先发准备卡再群派单，原工单阶段保持',async()=>{
 for(const status of ['pending_project','pending_dispatch']){
  const f=fixture({need:true,node:status==='pending_project'?null:'construction',status});f.row.projectId=null;
  const notifications=new DebugTaskNotificationService(f.db,f.bot,f.auth);
  const service=new DebuggingExecutionService(f.db,{getTicketOrThrow:async()=>f.row},f.fields,undefined,undefined,f.acceptance,undefined,notifications);
  const info=await service.assistInfo(id,'1879439246345450');assert.equal(info.canAssist,true);assert.equal(info.assistBlockedReason,'');
  await service.assist(id,{revision:0,staffId:person},'1879439246345450');
  assert.equal(f.row.status,status);assert.equal(f.row.projectId,null);assert.equal(f.row.deliveryFields.assistDebugStaffId,person);
  assert.deepEqual(mobileTasks(f.row,person).map(t=>t.id),['debugging']);assert.match(mobileTasks(f.row,person)[0].progress,/待完成/);assert.equal(mobileTasks(f.row,'unrelated').length,0);
  assert.equal(JSON.parse(f.db.data.dly_sys_param[0].paramValue).state,'cancelled');assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][1].header.title.content,'交付工单：请补齐调试准备信息');
  const requestId='33333333-3333-4333-8333-333333333333';
  await service.triggerAssistDispatch(id,{revision:1,requestId},'1879439246345450');
  assert.equal(f.calls.length,2);assert.equal(f.calls[1][3],'chat_id');
  assert.equal(f.row.status,status);assert.equal((await service.assistInfo(id,'1879439246345450')).canAssist,true);
 }
});
test('外部协助调试服务商未绑定飞书且准备未齐时，补齐通知推送项目负责人而非施工群',async()=>{
 const helper='44444444-4444-4444-8444-444444444444';
 const f=fixture({need:true,node:'construction',status:'pending_project'});f.row.projectId=null;
 f.db.data.dly_staff.push({id:helper,name:'外部协助调试人',status:'active',staffType:'provider_engineer',platformUserId:null});
 f.row.deliveryFields={...f.row.deliveryFields,projectManagerStaffId:person};
 const support={getTicketOrThrow:async()=>f.row,writeLog:async()=>{},nextExecRecordNo:async()=>'EXR-FIXTURE'};
 const notifications=new DebugTaskNotificationService(f.db,f.bot,f.auth);
 const service=new DebuggingExecutionService(f.db,support,f.fields,undefined,undefined,f.acceptance,undefined,notifications);
 await service.assist(id,{revision:0,staffId:helper},'1879439246345450');
 assert.equal(f.calls.length,1);
 assert.equal(f.calls[0][0],'lark-fixture');
 assert.equal(f.calls[0][3],'user_id');
 assert.equal(f.calls[0][1].header.title.content,'交付工单：请补齐调试准备信息');
 assert(f.calls[0][1].elements[0].text.content.includes('请在关联页补齐后继续调试'));
 const jobs=f.db.data.dly_sys_param.map(row=>({key:row.paramKey,...JSON.parse(row.paramValue)}));
 assert.equal(jobs.find(job=>job.key.includes(':assist:')).state,'cancelled');
 const preparation=jobs.find(job=>job.key.includes(':debug-info:'));
 assert.equal(preparation.kind,'debug-info');assert.equal(preparation.staffId,person);
 assert.equal(preparation.state,'sent');assert.equal(preparation.target,'personal');
});
test('协助不可办理时读取与提交返回相同具体原因，且无写入和通知',async()=>{
 for(const [status,node,mode,reason] of [
  ['completed','debugging','onsite','工单已完成'],['closed','construction','onsite','工单已关闭'],
  ['cancelled','construction','onsite','工单已取消'],['pending_acceptance','acceptance','onsite','当前处于验收节点'],
  ['pending_project',null,'none','本工单无需调试'],
 ]){
  const f=fixture({status,node,mode});const notifications=new DebugTaskNotificationService(f.db,f.bot,f.auth);
  const service=new DebuggingExecutionService(f.db,{getTicketOrThrow:async()=>f.row},f.fields,undefined,undefined,f.acceptance,undefined,notifications);
  const info=await service.assistInfo(id,'1879439246345450');assert.equal(info.canAssist,false);assert(info.assistBlockedReason.includes(reason));
  await assert.rejects(service.assist(id,{revision:0,staffId:person},'1879439246345450'),e=>e.message===info.assistBlockedReason);
  await assert.rejects(service.triggerAssistDispatch(id,{revision:0,requestId:'33333333-3333-4333-8333-333333333333'},'1879439246345450'),e=>e.message===info.assistBlockedReason);
  assert.equal(f.calls.length,0);assert.equal(f.db.data.dly_sys_param.length,0);assert.equal(f.row.deliveryRevision,0);
 }
});

test('验收列表批量计算与原单项计划一致，不读取完整资料且同地址只匹配一次',async()=>{
 const f=fixture({requirement:'offline_customer'});f.db.data.dly_contract=[];
 f.row.deliveryFields.manualSource=readContractDeliverySource({acceptanceRequirement:'offline_customer'});
 Object.assign(f.row.deliveryFields,{province:'广东省',city:'深圳市',district:'南山区',town:'粤海街道'});
 let fullReads=0,managerReads=0;
 f.fields.resolveManager=async()=>{managerReads++;return {staffId:person};};
 const original=f.fields.get;f.fields.get=async()=>{fullReads++;return original();};
 const user='1879439246345450';const expected=await f.acceptance.plannedTask(id,user);
 fullReads=0;managerReads=0;
 const rows=Array.from({length:12},(_,index)=>({...f.row,id:index?'other-'+index:id}));
 const batch=await f.acceptance.plannedTasks(rows,user);
 assert.equal(batch.size,12);assert.deepEqual(batch.get(id),expected);assert.equal(fullReads,0);assert.equal(managerReads,1);
 const saved={...expected,userId:'someone-else',staffId:'another-staff',state:'pending'};
 f.db.data.dly_sys_param.push({paramKey:'delivery-acceptance-task:'+id,paramValue:JSON.stringify(saved)});
 assert.equal((await f.acceptance.plannedTasks([f.row],user)).size,0,'历史正式指派不得被当前计划覆盖');
 f.db.data.dly_sys_param[0].paramValue=JSON.stringify({...saved,userId:user,staffId:person,state:'complete'});
 assert.equal((await f.acceptance.plannedTasks([f.row],user)).get(id).complete,true);
 assert.equal((await f.acceptance.plannedTasks([f.row],'aiservice-employee:'+person)).get(id).complete,true);
 f.row.status='pending_project';assert.equal((await f.acceptance.plannedTasks([f.row],user)).size,0);
});
test('验收批量投影使用合同来源及手动来源优先，其他用户无任务',async()=>{
 const f=fixture();f.db.data.dly_contract=[{id:'contract',deliverySource:readContractDeliverySource({acceptanceRequirement:'online'})}];f.row.contractId='contract';
 f.fields.get=async()=>{throw Error('不应读取完整工单');};
 assert.equal((await f.acceptance.plannedTasks([f.row],'1879439246345450')).size,1);
 assert.equal((await f.acceptance.plannedTasks([f.row],'other')).size,0);
 f.row.deliveryFields.manualSource=readContractDeliverySource({acceptanceRequirement:'none'});
 assert.equal((await f.acceptance.plannedTasks([f.row],'1879439246345450')).size,0);
});
