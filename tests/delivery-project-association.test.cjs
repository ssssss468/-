require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=require('path').resolve(__dirname,'../dist/shared',name.slice(8));return resolve.call(this,name,parent,...rest);};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const {BadRequestException,ForbiddenException}=require('@nestjs/common');
const {ProjectAssociationService}=require('../dist/server/modules/delivery/project-association.service.js');
const {DebugTaskNotificationService}=require('../dist/server/modules/delivery/debug-task-notification.service.js');
const {mobileTasks}=require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.js');
const id='11111111-1111-4111-8111-111111111111',GROUP='oc_e105600e958196ceaf83953a722c65c2',CONFIG='delivery-project-associator';
// 线上现网私聊配置（默认值同款），群配置为项目关联群；均为配置夹具，不发送任何真实消息。
const privateConfig={userId:'1879439246345450',name:'苏柳方',email:'suliufang@akeparking.cn'},groupConfig={target:'group',chatId:GROUP,name:'艾服务｜项目关联群'};
// In-memory fixture: conditions are compiled from the actual Drizzle predicates (equality only).
function database(seed={}){
 const data={dly_ticket:[],dly_sys_param:[],dly_ticket_log:[],dly_contract:[],dly_service_project:[],dly_service_grid:[],dly_staff:[],...seed};let sequence=0;
 const dialect=new PgDialect();
 const matches=(row,predicate)=>{
  if(!predicate)return true;const q=dialect.sqlToQuery(predicate);
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase());if(row[prop]!==q.params[+m[2]-1])return false;}
  const like=q.sql.match(/"param_key" LIKE \$(\d+)/);
  if(like&&!row.paramKey.startsWith(q.params[+like[1]-1].slice(0,-1)))return false;
  return true;
 };
 const db={data,transaction:async work=>work(db)};
 db.select=projection=>({from:table=>{let predicate;const b={where:p=>(predicate=p,b),for:()=>b,then:(ok,no)=>Promise.resolve(data[getTableName(table)].filter(r=>matches(r,predicate)).map(r=>projection?Object.fromEntries(Object.entries(projection).map(([k,c])=>[k,r[c.name.replace(/_([a-z])/g,(_,x)=>x.toUpperCase())]])):structuredClone(r))).then(ok,no)};return b;}});
 db.insert=table=>({values:values=>{let upsert;const run=()=>{const name=getTableName(table);for(const r of (Array.isArray(values)?values:[values])){const i=r.paramKey?data[name].findIndex(x=>x.paramKey===r.paramKey):-1;if(i<0)data[name].push({...structuredClone(r),id:r.id||'fixture-'+(++sequence)});else if(upsert)Object.assign(data[name][i],structuredClone(upsert));}return [];};
  const api={onConflictDoNothing:async()=>run(),onConflictDoUpdate:o=>(upsert=o.set,api),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};return api;}});
 db.update=table=>({set:patch=>({where:predicate=>{const run=()=>{const rows=data[getTableName(table)].filter(r=>matches(r,predicate));for(const row of rows)Object.assign(row,structuredClone(patch));return rows.map(r=>({id:r.id}));};return{returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}})});
 return db;
}
function fixture(config, flow={}){
 const row={id,ticketNo:'SC-UNIT',title:'项目关联单元夹具（非业务）',ticketType:'delivery',status:'pending_project',deliveryRevision:0,createdBy:'operator',updatedAt:new Date()};
 const db=database({dly_ticket:[row],...(config?{dly_sys_param:[{id:1,paramKey:CONFIG,paramValue:JSON.stringify(config),createdBy:'admin-0'}]}:{})});
 const calls=[],members=new Set(),lark={};
 const bot={associationCard:async(...args)=>{calls.push(args);return{message_id:'om_fixture'};},groupMember:async(c,u)=>members.has(u),updateCard:async()=>{}};
 const auth={getBatchLarkUserIds:async([u])=>[lark[u]||null]};
 const notices=new DebugTaskNotificationService(db,bot,auth);
 return {db,calls,bot,members,lark,service:new ProjectAssociationService(db,flow.base??{},bot,auth,flow.providers??{},notices,flow.acceptance??{},flow.fields??{})};
}
const stored=f=>f.db.data.dly_sys_param.find(r=>r.paramKey===CONFIG);
const jobOf=f=>JSON.parse(f.db.data.dly_sys_param.find(r=>r.paramKey==='delivery-project-association:'+id).paramValue);
test('未配置时默认仍为私聊苏柳方（默认值未改动）',async()=>{
 const f=fixture();assert.deepEqual(await f.service.config(),privateConfig);
 await f.service.queue(id,'operator');assert.equal(jobOf(f).target,undefined);assert.equal(f.calls[0][0],privateConfig.email);assert.equal(f.calls[0][3],'email');
});
test('私聊模式：历史请求体与显式 target:user 均按原结构落库，发卡仍走邮箱',async()=>{
 for(const body of [privateConfig,{target:'user',...privateConfig}]){
  const f=fixture();assert.deepEqual(await f.service.setConfig(body,'admin-1'),privateConfig);
  assert.deepEqual(JSON.parse(stored(f).paramValue),privateConfig);assert.equal(stored(f).createdBy,'admin-1');
  assert.deepEqual(await f.service.config(),privateConfig);
  await f.service.queue(id,'operator');const job=jobOf(f);assert.equal(job.target,undefined);assert.equal(job.email,privateConfig.email);
  assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],privateConfig.email);assert.equal(f.calls[0][3],'email');
  assert.equal((await f.service.get(id,privateConfig.userId,[])).canComplete,true);
  await assert.rejects(f.service.get(id,'other-user',[]),ForbiddenException);
 }
});
test('群模式：配置写入群ID并带审计，待办绑定群，以 chat_id 发卡',async()=>{
 const f=fixture();assert.deepEqual(await f.service.setConfig(groupConfig,'admin-1'),groupConfig);
 assert.deepEqual(JSON.parse(stored(f).paramValue),groupConfig);assert.equal(stored(f).createdBy,'admin-1');
 assert.deepEqual(await f.service.config(),groupConfig);
 await f.service.queue(id,'operator');const job=jobOf(f);assert.equal(job.target,'group');assert.equal(job.chatId,GROUP);assert.equal(job.userId,undefined);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],GROUP);assert.equal(f.calls[0][3],'chat_id');
 assert(f.calls[0][1].elements[1].actions[0].url.endsWith('/delivery/associate/'+id));
});
test('群模式可切回私聊：覆盖同一配置键，保留创建人并记录更新人',async()=>{
 const f=fixture();await f.service.setConfig(groupConfig,'admin-1');await f.service.setConfig(privateConfig,'admin-2');
 assert.equal(f.db.data.dly_sys_param.length,1);const row=stored(f);
 assert.deepEqual(JSON.parse(row.paramValue),privateConfig);assert.equal(row.createdBy,'admin-1');assert.equal(row.updatedBy,'admin-2');assert(row.updatedAt);
 assert.deepEqual(await f.service.config(),privateConfig);
});
test('非法配置一律拒绝且不落库：群ID格式、缺字段、多余字段、邮箱格式',async()=>{
 for(const body of [{target:'group',chatId:'abc',name:'x'},{target:'group',chatId:'oc_',name:'x'},{target:'group',chatId:GROUP,name:''},{target:'group',chatId:GROUP},{target:'group',chatId:GROUP,name:'x',email:'a@b.cn'},{...privateConfig,email:'bad'},{target:'user',chatId:GROUP},{userId:'abc',name:'x',email:'a@b.cn'},null]){
  const f=fixture();await assert.rejects(f.service.setConfig(body,'admin-1'),BadRequestException);assert.equal(f.db.data.dly_sys_param.length,0);
 }
 const g=fixture();await assert.rejects(g.service.setConfig({target:'group',chatId:'abc',name:'x'},'admin-1'),/群ID/);
 const p=fixture();await assert.rejects(p.service.setConfig({...privateConfig,email:'bad'},'admin-1'),/飞书邮箱/);
});
test('群待办仅群成员可办理：非成员、未关联飞书账号、成员查询失败均关闭（沿用现有校验）',async()=>{
 const f=fixture(groupConfig);await f.service.queue(id,'operator');
 f.lark['member-user']='lark-1';f.lark['outsider']='lark-2';f.members.add('lark-1');
 assert.equal((await f.service.get(id,'member-user',[])).canComplete,true);
 await assert.rejects(f.service.get(id,'outsider',[]),ForbiddenException);
 await assert.rejects(f.service.get(id,'no-lark-account',[]),ForbiddenException);
 await assert.rejects(f.service.complete(id,{projectRecordId:'recabc',revision:0},'outsider'),ForbiddenException);
 f.bot.groupMember=async()=>{throw new Error('飞书群成员查询失败');};
 await assert.rejects(f.service.get(id,'member-user',[]),/飞书群成员查询失败/);
});
test('历史无群ID的群待办：群配置下补齐群ID后发卡，否则失败关闭且不发送',async()=>{
 for(const [config,sent] of [[groupConfig,true],[privateConfig,false]]){
  const f=fixture(config);
  f.db.data.dly_sys_param.push({id:'legacy',paramKey:'delivery-project-association:'+id,paramValue:JSON.stringify({target:'group',chatId:'',name:'待配置机器人群',state:'pending',card:'pending'}),createdBy:'operator'});
  await f.service.notify(id,'operator');const job=jobOf(f);
  assert.equal(job.card,sent?'sent':'failed');assert.equal(f.calls.length,sent?1:0);
  if(sent)assert.equal(job.chatId,GROUP);else assert.match(job.cardError,/请先配置机器人接收群/);
  assert.equal(f.db.data.dly_ticket_log.length,1);
 }
});

const gridStaff='22222222-2222-4222-8222-222222222222';
const otherStaff='33333333-3333-4333-8333-333333333333';
const manager={gridId:'grid-a',staffId:gridStaff,staffName:'网格员'};
const associationInput={projectRecordId:'recproject',revision:0};
const gridAddress=['广东省','佛山市','禅城区','祖庙街道'];

async function pendingAssociation({previousStaff='',needConstruction=false,dispatchMode='onsite',match=manager,personStatus='active',bound=true}={}){
 const args=[],providerCalls=[];
 const gridState={match};
 const f=fixture(privateConfig,{
  base:{batchGet:async()=>[{record_id:'recproject',fields:{项目名称:'测试车场',省:'不同省份',市:'不同城市','区／县':'不同区',所属服务网格:['recgrid']}}]},
  fields:{resolveManager:async(...address)=>{
   args.push(address);
   if(gridState.match instanceof Error)throw gridState.match;
   return gridState.match;
  }},
  providers:{queue:async(...call)=>{providerCalls.push(call);}},
  acceptance:{plan:async()=>null},
 });
 const order=f.db.data.dly_ticket[0];
 Object.assign(order,{
  contractId:'contract-fixture',needConstruction,dispatchMode,
  deliveryFields:{
   province:gridAddress[0],city:gridAddress[1],district:gridAddress[2],town:gridAddress[3],
   debugStaffId:previousStaff,projectManagerStaffId:otherStaff,
  },
 });
 f.db.data.dly_contract.push({id:'contract-fixture'});
 f.db.data.dly_service_grid.push({id:'grid-a',gridNo:'BASE-recgrid',staffId:gridStaff,status:'active'});
 f.db.data.dly_staff.push({id:gridStaff,platformUserId:bound?'apass-grid':null,status:personStatus});
 f.lark['apass-grid']='lark-grid';
 await f.service.queue(id,'operator');
 f.calls.length=0;
 return {...f,order,gridState,args,providerCalls,complete:()=>f.service.complete(id,associationInput,needConstruction&&dispatchMode!=='none'?'apass-grid':privateConfig.userId)};
}

test('无需施工需调试：按工单四级服务地址网格覆盖首次预填值，通知网格员并授权调试',async()=>{
 for(const previousStaff of ['',gridStaff,otherStaff]){
  const f=await pendingAssociation({previousStaff});
  await f.complete();
  assert.deepEqual(f.args,[gridAddress]);
  assert.equal(f.order.status,'pending_subsystem');
  assert.equal(f.order.currentNode,'debugging');
  assert.equal(f.order.gridId,manager.gridId);
  assert.equal(f.order.handlerStaffId,gridStaff);
  assert.equal(f.order.deliveryFields.debugStaffId,gridStaff);
  assert.equal(f.order.deliveryFields.projectManagerStaffId,gridStaff);
  assert.deepEqual(mobileTasks(f.order,gridStaff).map(task=>task.id),['debugging']);
  assert.deepEqual(mobileTasks(f.order,otherStaff),[]);
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'lark-grid');
  assert.equal(f.calls[0][3],'user_id');
  assert.match(f.calls[0][1].elements[1].actions[0].url,new RegExp('/'+id+'\\?category=debugging&task=debugging$'));
  const notification=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-debug-notification:'+id+':'+gridStaff);
  assert.equal(JSON.parse(notification.paramValue).messageId,'om_fixture');
 }
});

test('网格员不存在、匹配不唯一、停用或未绑飞书时保留待关联，修复后原待办可重试',async()=>{
 for(const options of [
  {match:{gridId:null,staffId:null},reason:/未匹配/},
  {match:new BadRequestException('匹配到多个网格'),reason:/多个网格/},
  {personStatus:'inactive',reason:/未启用/},
  {bound:false,reason:/未绑定/},
 ]){
  const f=await pendingAssociation({...options,previousStaff:otherStaff});
  await assert.rejects(f.complete(),options.reason);
  assert.equal(f.order.status,'pending_project');
  assert.equal(jobOf(f).state,'pending');
  assert.equal(f.order.projectId,undefined);
  assert.equal(f.calls.length,0);
  assert.match(f.db.data.dly_ticket_log.find(row=>row.action==='debugging_grid_assignment_blocked').content,/重新提交项目关联/);
  f.gridState.match=manager;
  Object.assign(f.db.data.dly_staff[0],{status:'active',platformUserId:'apass-grid'});
  await f.complete();
  assert.equal(f.order.handlerStaffId,gridStaff);
  assert.equal(f.calls.length,1);
 }
});

test('已完成关联可以重复提交且不覆盖改派结果，也不重复飞书通知',async()=>{
 const f=await pendingAssociation();
 await f.complete();
 f.order.deliveryFields.debugStaffId=otherStaff;
 f.order.handlerStaffId=otherStaff;
 f.order.deliveryRevision=2;
 await f.complete();
 assert.equal(jobOf(f).state,'complete');
 assert.equal(f.order.deliveryFields.debugStaffId,otherStaff);
 assert.equal(f.order.handlerStaffId,otherStaff);
 assert.equal(f.order.deliveryRevision,2);
 assert.equal(f.calls.length,1);
 assert.equal(f.args.length,1);
});

test('需施工需调试建单即通知网格，关联保留调试人员；无需调试仍不按网格通知',async()=>{
 const construction=await pendingAssociation({previousStaff:otherStaff,needConstruction:true});
 assert.equal(jobOf(construction).mode,'grid-preparation');
 assert.equal(jobOf(construction).userId,'apass-grid');
 await construction.complete();
 assert.equal(construction.order.status,'pending_dispatch');
 assert.equal(construction.order.deliveryFields.debugStaffId,otherStaff);
 assert.equal(construction.providerCalls.length,1);
 const noDebugging=await pendingAssociation({dispatchMode:'none'});
 await noDebugging.complete();
 assert.equal(noDebugging.order.currentNode,'acceptance');
 assert.equal(construction.args.length>0,true);
 assert.deepEqual(noDebugging.args,[]);
 assert.deepEqual(noDebugging.calls,[]);
});

test('需施工需调试建单个人卡片不等施工派单，群配置不授予无关成员权限',async()=>{
 const f=await pendingAssociation({needConstruction:true});
 assert.equal(f.order.status,'pending_project');
 assert.equal(f.providerCalls.length,0);
 assert.equal(jobOf(f).card,'sent');
 const doc=await f.service.get(id,'apass-grid',[]);
 assert.equal(doc.gridAssociation,true);assert.equal(doc.canComplete,true);
 await assert.rejects(f.service.get(id,privateConfig.userId,[]),ForbiddenException);
 await assert.rejects(f.service.complete(id,associationInput,privateConfig.userId),ForbiddenException);
 f.order.status='in_progress';f.order.currentNode='construction';
 await f.service.notify(id,'operator');
 assert.notEqual(jobOf(f).state,'voided');
});

test('网格项目列表在服务端限定本人网格，唯一地址建议不自动关联，多项不给默认项',async()=>{
 const f=await pendingAssociation({needConstruction:true});
 f.order.deliveryFields.serviceAddress='广东省佛山市禅城区祖庙路1号';
 const projects=[
  {record_id:'recExact',fields:{项目名称:'本项目',详细地址:'广东省佛山市禅城区祖庙路1号',所属服务网格:['recgrid']}},
  {record_id:'recOther',fields:{项目名称:'外网格',详细地址:'广东省佛山市禅城区祖庙路1号',所属服务网格:['recother']}},
  {record_id:'recDemo',fields:{项目名称:'演示',详细地址:'广东省佛山市禅城区祖庙路1号',所属服务网格:['recgrid'],演示数据:true}},
  {record_id:'recSameDistrict',fields:{项目名称:'同区不同项目',详细地址:'广东省佛山市禅城区祖庙路2号',所属服务网格:['recgrid']}},
 ];
 f.service.base.search=async()=>({items:projects,has_more:false});
 const result=await f.service.projects(id,'apass-grid',[],'');
 assert.deepEqual(result.items.map(item=>item.id),['recExact','recSameDistrict']);
 assert.equal(result.uniqueMatch.id,'recExact');assert.equal(result.suggestedProjectId,'recExact');
 assert.equal(f.order.projectId,undefined);assert.equal(jobOf(f).state,'pending');
 projects.push({record_id:'recDuplicate',fields:{...projects[0].fields,项目名称:'另一匹配'}});
 assert.equal((await f.service.projects(id,'apass-grid',[],'')).uniqueMatch,null);
 await assert.rejects(f.service.projects(id,'apass-grid',[],'','bad-cursor'),/分页参数/);
 await assert.rejects(f.service.projects(id,'stranger',[],''),ForbiddenException);
});

test('伪造跨网格项目不能保存；管理员代办仍受本单网格范围约束',async()=>{
 const f=await pendingAssociation({needConstruction:true});
 f.service.base.batchGet=async()=>[{record_id:'recproject',fields:{项目名称:'外网格项目',所属服务网格:['recother']}}];
 await assert.rejects(f.complete(),/本人网格/);
 await assert.rejects(f.service.complete(id,associationInput,'admin',['aiservice_admin']),/本人网格/);
 assert.equal(f.order.status,'pending_project');assert.equal(jobOf(f).state,'pending');
});

test('项目保存后网格员仍能进入子系统准备入口且施工派单节点不回退',async()=>{
 const f=await pendingAssociation({needConstruction:true,previousStaff:otherStaff});
 f.service.subsystems={preparationPermission:async()=>({canEdit:true,lockedReason:''})};
 await f.complete();
 const result=await f.service.get(id,'apass-grid',[]);
 assert.equal(result.projectRecordId,'recproject');assert.equal(result.projectName,'测试车场');
 assert.equal(result.canComplete,false);assert.equal(result.canAssociateSubsystems,true);
 f.order.status='in_progress';f.order.currentNode='construction';f.order.handlerStaffId='construction-worker';
 await f.service.notify(id,'operator');
 assert.equal(f.order.status,'in_progress');assert.equal(f.order.handlerStaffId,'construction-worker');
 assert.equal(jobOf(f).state,'complete');
 await f.complete();assert.equal(f.order.status,'in_progress');
});

test('网格正式创建授权拒绝作废、未知任务状态、终态与项目映射不一致，不把历史群任务升格',async()=>{
 for(const mutation of ['voided','broken','cancelled','completed','project-mismatch','progress-mismatch']){
  const f=await pendingAssociation({needConstruction:true});
  if(['voided','broken'].includes(mutation)){
   const parameter=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-project-association:'+id);
   const job=JSON.parse(parameter.paramValue);job.state=mutation;parameter.paramValue=JSON.stringify(job);
  }else if(mutation==='progress-mismatch')f.order.status='in_progress';
  else if(mutation==='project-mismatch'){
   await f.complete();
   f.db.data.dly_service_project[0].source='target_base:recOther';
  }else f.order.status=mutation;
  await assert.rejects(f.service.authorizeGridTask(id,'apass-grid',[]));
 }
 const old=fixture(groupConfig);await old.service.queue(id,'operator');
 await assert.rejects(old.service.authorizeGridTask(id,'admin',['aiservice_admin']),/未开放/);
});

test('关联页子系统入口与真实准备权限服务同源，缺依赖或已执行时关闭，审批等待期允许',async()=>{
 const f=await pendingAssociation({needConstruction:true});await f.complete();
 assert.equal((await f.service.get(id,'apass-grid',[])).canAssociateSubsystems,false);
 const calls=[];
 f.service.subsystems={preparationPermission:async(...args)=>{
  calls.push(args);return {canEdit:f.order.status==='pending_debug_approval',lockedReason:'已有执行资料'};
 }};
 f.order.currentNode='debugging';f.order.status='pending_debug_approval';
 let result=await f.service.get(id,'apass-grid',[]);
 assert.equal(result.canAssociateSubsystems,true);assert.equal(result.canCreateSubsystem,true);
 f.order.status='in_progress';
 result=await f.service.get(id,'apass-grid',[]);
 assert.equal(result.canAssociateSubsystems,false);assert.equal(result.canCreateSubsystem,false);
 assert.equal(result.subsystemLockedReason,'已有执行资料');assert.equal(calls.length,2);
});

test('网格员未绑定接收账号时通知失败留待办，修复后重试不重复创建',async()=>{
 const f=await pendingAssociation({needConstruction:true,bound:false});
 assert.equal(jobOf(f).card,'failed');assert.match(jobOf(f).cardError,/绑定/);
 Object.assign(f.db.data.dly_staff[0],{platformUserId:'apass-grid'});
 await f.service.notify(id,'operator');
 assert.equal(jobOf(f).card,'sent');assert.equal(f.calls.length,1);
 await f.service.notify(id,'operator');assert.equal(f.calls.length,1);
});
