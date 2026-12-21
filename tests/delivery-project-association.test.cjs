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
 const data={dly_ticket:[],dly_sys_param:[],dly_ticket_log:[],dly_contract:[],dly_service_project:[],dly_service_grid:[],dly_staff:[],dly_ticket_exec_record:[],...seed};let sequence=0;
 const dialect=new PgDialect();
 const matches=(row,predicate)=>{
  if(!predicate)return true;const q=dialect.sqlToQuery(predicate);
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase());if(row[prop]!==q.params[+m[2]-1])return false;}
  const like=q.sql.match(/"param_key" LIKE \$(\d+)/);
  if(like&&!row.paramKey.startsWith(q.params[+like[1]-1].slice(0,-1)))return false;
  return true;
 };
 const db={data,transaction:async work=>work(db)};
 db.select=projection=>({from:table=>{let predicate;let rowCount;const run=()=>Promise.resolve(data[getTableName(table)].filter(r=>matches(r,predicate)).slice(0,rowCount).map(r=>projection?Object.fromEntries(Object.entries(projection).map(([k,c])=>[k,r[c.name.replace(/_([a-z])/g,(_,x)=>x.toUpperCase())]])):structuredClone(r)));const b={where:p=>(predicate=p,b),for:()=>b,limit:n=>(rowCount=n,b),then:(ok,no)=>run().then(ok,no)};return b;}});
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
 return {db,calls,bot,members,lark,service:new ProjectAssociationService(db,flow.base??{},bot,auth,flow.providers??{}, {}, notices,flow.acceptance??{},flow.fields??{})};
}
const stored=f=>f.db.data.dly_sys_param.find(r=>r.paramKey===CONFIG);
const jobOf=f=>JSON.parse(f.db.data.dly_sys_param.find(r=>r.paramKey==='delivery-project-association:'+id).paramValue);
test('未配置时默认仍为私聊苏柳方（默认值未改动）',async()=>{
 const f=fixture();assert.deepEqual(await f.service.config(),privateConfig);
});
test('私聊模式：历史请求体与显式 target:user 均按原结构落库',async()=>{
 for(const body of [privateConfig,{target:'user',...privateConfig}]){
  const f=fixture();assert.deepEqual(await f.service.setConfig(body,'admin-1'),privateConfig);
  assert.deepEqual(JSON.parse(stored(f).paramValue),privateConfig);assert.equal(stored(f).createdBy,'admin-1');
  assert.deepEqual(await f.service.config(),privateConfig);
 }
});
test('群模式：配置写入群ID并带审计，但创建交付工单的卡片固定发给本单项目负责人',async()=>{
 const f=fixture();assert.deepEqual(await f.service.setConfig(groupConfig,'admin-1'),groupConfig);
 assert.deepEqual(JSON.parse(stored(f).paramValue),groupConfig);assert.equal(stored(f).createdBy,'admin-1');
 assert.deepEqual(await f.service.config(),groupConfig);
 const g=await pendingAssociation({config:groupConfig});
 const job=jobOf(g);assert.equal(job.target,undefined);assert.equal(job.chatId,undefined);
 assert.equal(job.gridStaffId,gridStaff);assert.equal(job.userId,'apass-grid');assert.equal(job.card,'sent');
 assert.equal(g.calls0[0][0],'lark-grid');assert.equal(g.calls0[0][3],'user_id');
 assert(g.calls0[0][1].elements[1].actions[0].url.endsWith('/delivery/associate/'+id));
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
test('关联待办仅本单项目负责人可办理：无关人员不可查看或提交',async()=>{
 const f=await pendingAssociation();
 f.lark['outsider']='lark-2';
 assert.equal((await f.service.get(id,'apass-grid',[])).canComplete,true);
 await assert.rejects(f.service.get(id,'outsider',[]),ForbiddenException);
 await assert.rejects(f.service.get(id,privateConfig.userId,[]),ForbiddenException);
 await assert.rejects(f.service.complete(id,{...associationInput,projectRecordId:'recabc'},'outsider'),ForbiddenException);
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
const associationInput={projectRecordId:'recproject',revision:0,operatorInfo:'运营方/管理方'};
const gridAddress=['广东省','佛山市','禅城区','祖庙街道'];

async function pendingAssociation({previousStaff='',needConstruction=false,dispatchMode='onsite',match=manager,personStatus='active',bound=true,config=privateConfig}={}){
 const args=[],providerCalls=[];
 const gridState={match};
  const projectManager=dispatchMode==='none'?gridStaff:(previousStaff||gridStaff);
  const rows=[{id:gridStaff,name:'网格员',platformUserId:bound?'apass-grid':null,status:personStatus}];
  if(previousStaff===otherStaff)rows.push({id:otherStaff,name:'其他负责人',platformUserId:bound?'apass-grid':null,status:personStatus});
 const f=fixture(config,{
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
  contractId:'contract-fixture',needConstruction,dispatchMode,gridId:manager.gridId,
  deliveryFields:{
   province:gridAddress[0],city:gridAddress[1],district:gridAddress[2],town:gridAddress[3],
   debugStaffId:previousStaff,projectManagerStaffId:projectManager,
  },
 });
 f.db.data.dly_contract.push({id:'contract-fixture'});
 f.db.data.dly_service_grid.push({id:'grid-a',gridNo:'BASE-recgrid',staffId:gridStaff,status:'active'});
  f.db.data.dly_staff.push(...rows);
 if(!matchFailure(match))f.lark['apass-grid']='lark-grid';
 await f.service.queue(id,'operator');
 const calls0=f.calls.slice();
 f.calls.length=0;
 return {...f,order,gridState,args,providerCalls,calls0,complete:()=>f.service.complete(id,associationInput,'apass-grid')};
}
const matchFailure=match=>match instanceof Error||(!!match&&!match.staffId);

test('无需施工需调试：按工单四级服务地址网格覆盖首次预填值，通知网格员并授权调试',async()=>{
 for(const previousStaff of ['',gridStaff,otherStaff]){
  const f=await pendingAssociation({previousStaff});
  await f.complete();
  assert.ok(f.args.length>=1);assert.deepEqual(f.args[0],gridAddress);
  assert.equal(f.order.status,'pending_subsystem');
  assert.equal(f.order.currentNode,'debugging');
  assert.equal(f.order.gridId,manager.gridId);
  const assignee=previousStaff||gridStaff;
  assert.equal(f.order.handlerStaffId,assignee);
  assert.equal(f.order.deliveryFields.debugStaffId,assignee);
  assert.equal(f.order.deliveryFields.projectManagerStaffId,gridStaff);
  assert.equal(f.order.deliveryFields.operatorInfo,'运营方/管理方');
  assert.deepEqual(mobileTasks(f.order,assignee).map(task=>task.id),['debugging']);
  assert.deepEqual(mobileTasks(f.order,otherStaff),previousStaff===otherStaff?mobileTasks(f.order,otherStaff):[]);
  assert.equal(f.calls.length,0);
  assert(!f.db.data.dly_sys_param.some(row=>row.paramKey==='delivery-debug-notification:'+id+':'+gridStaff));
 }
});

test('网格员不存在、匹配不唯一、停用或未绑飞书时保留待关联，修复后原待办可重试',async()=>{
 for(const options of [
  {match:{gridId:null,staffId:null},reason:/尚未绑定/},
  {match:new BadRequestException('匹配到多个网格'),reason:/尚未绑定/},
  {personStatus:'inactive',reason:/尚未绑定/},
  {bound:false,reason:/尚未绑定/},
 ]){
  const f=await pendingAssociation({...options,previousStaff:otherStaff});
  assert.equal(jobOf(f).state,'pending');
  assert.equal(jobOf(f).card,'failed');
  assert.match(jobOf(f).cardError,options.reason);
  assert.equal(f.order.status,'pending_project');
  assert.equal(f.order.projectId,undefined);
  assert.equal(f.calls.length,0);
 assert.equal(f.db.data.dly_ticket_log.some(row=>row.action==='project_association_card'),true);
  f.gridState.match=manager;
 Object.assign(f.db.data.dly_staff.find(row=>row.id===otherStaff),{status:'active',platformUserId:'apass-grid'});
 f.lark['apass-grid']='lark-grid';
  await f.service.notify(id,'operator');
  assert.equal(jobOf(f).card,'sent');
 assert.equal(jobOf(f).gridStaffId,otherStaff);
 }
});

test('已完成关联可以重复提交且不覆盖改派结果，也不重复飞书通知',async()=>{
 const f=await pendingAssociation();
 await f.complete();
 f.order.deliveryFields.debugStaffId=otherStaff;
 f.order.handlerStaffId=otherStaff;
 f.order.deliveryRevision=2;
 f.db.data.dly_staff.push({id:otherStaff,name:'其他负责人',platformUserId:'apass-grid',status:'active'});
 const parameter=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-project-association:'+id);
 parameter.paramValue=JSON.stringify({...jobOf(f),gridStaffId:otherStaff});
 await f.complete();
 assert.equal(jobOf(f).state,'complete');
 assert.equal(f.order.deliveryFields.debugStaffId,otherStaff);
 assert.equal(f.order.handlerStaffId,otherStaff);
 assert.equal(f.order.deliveryRevision,2);
 assert.equal(f.calls.length,0);
 assert.equal(f.args.length,1);
});

test('需施工需调试建单即通知网格，关联保留调试人员；其他工单同样发给项目负责人',async()=>{
 const construction=await pendingAssociation({previousStaff:otherStaff,needConstruction:true});
 assert.equal(jobOf(construction).mode,'grid-preparation');
 assert.equal(jobOf(construction).userId,'apass-grid');
 assert.equal(jobOf(construction).gridId,manager.gridId);
 await construction.complete();
 assert.equal(construction.order.status,'pending_dispatch');
 assert.equal(construction.order.deliveryFields.debugStaffId,otherStaff);
 assert.equal(construction.providerCalls.length,1);
 assert.equal(construction.order.gridId,manager.gridId);
 const noDebugging=await pendingAssociation({dispatchMode:'none'});
 await noDebugging.complete();
 assert.equal(noDebugging.order.currentNode,'acceptance');
 assert.equal(construction.args.length,0);
 assert.equal(noDebugging.args.length,0);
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

test('项目负责人或内部调试人员进入关联页时可看到并办理项目和运营方字段',async()=>{
 const f=await pendingAssociation({previousStaff:gridStaff,needConstruction:true});
 const assigned={id:gridStaff,platformUserId:'debug-user',status:'active',employeeId:'debug-user'};
 f.db.data.dly_staff[0]=assigned;
 f.order.currentNode='debugging';
 f.order.deliveryFields.projectManagerStaffId=otherStaff;
 const parameter=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-project-association:'+id);
 const job=JSON.parse(parameter.paramValue);
 job.gridStaffId=otherStaff;
 parameter.paramValue=JSON.stringify(job);
 const doc=await f.service.get(id,'debug-user',[]);
 assert.equal(doc.canComplete,true);
 assert.equal(doc.operatorRequired,true);
 assert.equal(doc.canEditOperator,true);
});

test('网格准备已进入施工或审批等待时仍可关联项目，且保留当前节点与处理人',async()=>{
 const f=await pendingAssociation({needConstruction:true,previousStaff:gridStaff});
 f.order.currentNode='construction';
 f.order.status='pending_construction';
 const parameter=f.db.data.dly_sys_param.find(row=>row.paramKey==='delivery-project-association:'+id);
 const job=JSON.parse(parameter.paramValue);
 job.gridId=manager.gridId;
 parameter.paramValue=JSON.stringify(job);
 f.service.managerNotifications.progress=async()=>{};
 f.service.debugNotifications.deliver=async()=>{};
 const beforeHandler=f.order.handlerStaffId;
 const doc=await f.service.get(id,'apass-grid',[]);
 assert.equal(doc.canComplete,true);
 await f.complete();
 assert.equal(f.order.projectId!==undefined,true);
 assert.equal(f.order.currentNode,'construction');
 assert.equal(f.order.status,'pending_construction');
 assert.equal(f.order.handlerStaffId,beforeHandler);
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

test('普通网格员仍不能保存跨网格项目；管理员可查看全部正式项目并保存跨网格项目',async()=>{
 const f=await pendingAssociation({needConstruction:true});
 const projects=[
  {record_id:'recproject',fields:{项目名称:'外网格项目',详细地址:'广东省佛山市禅城区祖庙路1号',所属服务网格:['recother']}},
  {record_id:'recadmin',fields:{项目名称:'管理项目',详细地址:'广东省佛山市南海区桂城街道1号',所属服务网格:['recadmin-grid']}},
  {record_id:'recDemoAdmin',fields:{项目名称:'演示项目',详细地址:'广东省佛山市禅城区祖庙路1号',所属服务网格:['recother'],演示数据:true}},
 ];
 f.order.deliveryFields.serviceAddress='广东省佛山市禅城区祖庙路1号';
 f.service.base.search=async()=>({items:projects,has_more:false});
 const adminProjects=await f.service.projects(id,'admin',['aiservice_admin'],'');
 assert.deepEqual(adminProjects.items.map(item=>item.id),['recproject','recadmin']);
 assert.equal(adminProjects.suggestions.length,1);
 assert.equal(adminProjects.suggestedProjectId,'recproject');
 assert.equal(adminProjects.items.some(item=>item.id==='recDemoAdmin'),false);
 const regularProjects=await f.service.projects(id,'apass-grid',[],'');
 assert.deepEqual(regularProjects.items,[]);
 f.order.status='pending_dispatch';
 f.service.managerNotifications.progress=async()=>{};
 f.service.managerNotifications.deliver=async()=>{};
 f.service.debugNotifications.deliver=async()=>{};
 f.service.base.batchGet=async()=>[projects[0]];
 await assert.rejects(f.complete(),/本单网格/);
 assert.equal(f.order.deliveryRevision,0);
 await f.service.complete(id,associationInput,'admin',['aiservice_admin']);
 assert.ok(f.order.projectId);
 assert.equal(f.db.data.dly_service_project[0].source,'target_base:recproject');
 assert.equal(f.order.status,'pending_dispatch');
 assert.equal(jobOf(f).state,'complete');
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
