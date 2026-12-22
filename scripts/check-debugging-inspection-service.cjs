// Exercise the real service against an isolated in-memory database boundary.
// No live application, object storage, message delivery, or external API is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const modules = new Map();
class BusinessError extends Error {}
const decorator = () => () => {};
const tables = {staff:{id:'staff.id',platformUserId:'staff.platformUserId'},ticket:{id:'ticket.id'},ticketExecRecord:{id:'record.id',staffId:'record.staffId'},ticketLog:{}};

function load(file) {
  file = path.resolve(file);
  if (modules.has(file)) return modules.get(file).exports;
  const m = new Module(file, module);
  modules.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const native = m.require.bind(m);
  m.require = id => {
    if (id === '@nestjs/common') return {
      Inject:decorator, Optional:decorator, Injectable:decorator,
      Body:decorator,Controller:decorator,Get:decorator,Post:decorator,Put:decorator,Param:decorator,Req:decorator,
      BadRequestException:class extends BusinessError {status=400}, ForbiddenException:class extends BusinessError {status=403}, ConflictException:class extends BusinessError {status=409},
    };
    if (id === '@lark-apaas/fullstack-nestjs-core') return {NeedLogin:decorator,CanRole:decorator};
    if (id === 'drizzle-orm') return {and:(...terms)=>terms,desc:()=>null,eq:(column,value)=>({column,value}),inArray:()=>null,sql:(_parts,...args)=>({revision:args.at(-1)})};
    if (id.endsWith('/database/schema')) return tables;
    if (id.startsWith('@shared/')) return load(root + '/shared/' + id.slice(8) + '.ts');
    if(id==='./amap-checkin-address')return {resolveCheckinAddress:async()=> '隔离测试地址'};
    if (id.startsWith('.')) {
      const next = path.resolve(path.dirname(file), id) + '.ts';
      if (next.includes(path.sep + 'shared' + path.sep) || id === './debugging-inspection-context')
        return load(next);
      return {};
    }
    return native(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true},
  }).outputText, file);
  return m.exports;
}
const debugging = load(root + '/shared/delivery-source/debugging-execution.ts');
const construction = load(root + '/shared/delivery-source/construction-execution.ts');
const delivery = load(root + '/shared/delivery-source/delivery-fields.ts');
const {DebuggingExecutionService} = load(root + '/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts');
const checklist = {name:'施工检查清单.pdf',url:'https://files.example.test/checklist.pdf',filePath:'construction/order-1/checklist.pdf'};
const debugFile = {name:'调试记录.pdf',url:'https://files.example.test/debug.pdf',filePath:'debugging/order-1/debug.pdf'};
const now = '2026-12-15T10:00:00.000Z';
const subsystemId = '44444444-4444-4444-8444-444444444444';
const subsystem = {id:subsystemId,name:'历史门禁子系统',productType:'人行门禁',systemSoftware:'门禁管理'};
const {subsystemPhotoRules} = load(root + '/shared/delivery-source/subsystem-association.ts');
const requiredSubsystemPhotos = Object.fromEntries(subsystemPhotoRules(subsystem).rules
  .filter(rule => rule.required && rule.min > 0)
  .map(rule => [`sub:${subsystemId}:${rule.key}`,Array.from({length:rule.min},(_,index) => ({
    ...debugFile,filePath:`debugging/order-1/${rule.key}-${index}.png`,
  }))]));
let checks = 0;
function equal(actual, expected) { assert.deepEqual(actual, expected); checks++; }
async function rejects(promise, pattern) { await assert.rejects(promise, pattern); checks++; }

function fixture(options = {}) {
  const row = {
    id:'order-1',ticketType:'delivery',currentNode:'debugging',status:'pending_debugging',projectId:options.projectId ?? 'project-1',
    handlerStaffId:'11111111-1111-4111-8111-111111111111',deliveryRevision:0,updatedAt:new Date(now),
    constructionExecution:options.constructionExecution ?? construction.constructionStateSchema.parse({}),
  };
  const fieldDoc = {
    ticketId:row.id,revision:0,contractId:null,contractNo:null,projectId:options.projectId ?? 'project-1',projectName:'隔离验收项目',
    projectAddress:'测试地址',projectManagerName:null,erpOrderNo:null,needConstruction:options.needConstruction ?? true,
    debugMode:options.debugMode ?? 'onsite',surveyTicketNo:null,materialRows:[],surveyAttachments:[],
    source:delivery.contractDeliverySourceSchema.parse({acceptanceRequirement:'online'}),
    values:delivery.deliveryFieldValuesSchema.parse({debugStaffId:'11111111-1111-4111-8111-111111111111',constructionStaffId:'22222222-2222-4222-8222-222222222222',subsystemIds:options.subsystemIds ?? [subsystemId],operatorInfo:options.operatorInfo ?? '历史运营方'}),
    subsystems:options.subsystems ?? [subsystem],missingFields:[],
  };
  const activeVisit = {departedAt:null,at:now,longitude:113,latitude:23,address:'隔离测试地址',staffId:'11111111-1111-4111-8111-111111111111',userId:'worker',outAt:null,outFile:null,signFile:null};
  let state = debugging.debuggingState.parse(options.state ?? (options.debugMode ? {} : {appointmentAt:now,visits:[activeVisit]}));
  const logs = [], snapshots = [];
  const staffType = options.constructionStaffType ?? 'provider_engineer';
  const db = {
    select: selection => {
      let staffFilter,identity;
      const terminal = {
        limit:async() => identity ? (options.people??[]).filter(p=>p.platformUserId===identity&&p.status==='active') : selection && 'legacyReturn' in selection
          ? snapshots.filter(item=>item.actionName==='回程打卡（回到驻点）').map(item=>({legacyReturn:item.executionPayload})).slice(0,1)
          : selection && 'staffType' in selection
          ? [{staffType}]
          : [{payload:{debugging:structuredClone(state)}}],
        orderBy:() => selection && 'hoursPayload' in selection ? snapshots.filter(item=>item.executionPayload.assistHours&&(!staffFilter||item.staffId===staffFilter)).map(item=>({hoursPayload:structuredClone(item.executionPayload.assistHours)})) : selection && 'user' in selection ? snapshots.filter(item=>item.actionName==='保存调试草稿').map(item=>({id:item.recordNo,at:item.happenedAt,user:item.createdBy,payload:structuredClone(item.executionPayload)})) : terminal,
      };
      return {from:() => ({where:terms => {staffFilter=Array.isArray(terms)&&terms.find(t=>t?.column===tables.ticketExecRecord.staffId)?.value;identity=Array.isArray(terms)&&terms.find(t=>t?.column===tables.staff.platformUserId)?.value;return terminal;}})};
    },
    transaction:async callback => callback({
      update:() => ({set:patch => ({where:terms => ({returning:async() => {
        const expected=terms.find(term=>term && typeof term.revision==='number');
        if(expected && expected.revision!==row.deliveryRevision)return [];
        Object.assign(row,patch);return [{id:row.id}];
      }})})}),
      insert:table => ({values:async value => {
        if(table === tables.ticketExecRecord) {
          snapshots.push(structuredClone(value));
          state = debugging.debuggingState.parse(value.executionPayload.debugging);
        } else logs.push(value);
      }}),
    }),
  };
  const service = new DebuggingExecutionService(db,
    {getTicketOrThrow:async() => structuredClone(row),nextExecRecordNo:async() => 'R-' + (snapshots.length + 1)},
    {get:async() => structuredClone(fieldDoc)});
  if(!options.people)service.actor = async user => ({
    id:user === 'worker' ? '11111111-1111-4111-8111-111111111111' : user === 'assistant' ? '33333333-3333-4333-8333-333333333333' : 'other-worker',
    staffType:options.executionStaffType ?? 'internal_engineer',
  });
  const get = (user='worker', manager=false) => service.get(row.id,user,manager);
  const send = (body,user='worker') => service.command(row.id,{revision:row.deliveryRevision,...body},user);
  return {row,fieldDoc,service,get,send,snapshots,logs,get state(){return state;}};
}
const inspection = values => ({values:{equipmentConsistent:'一致',constructionResult:'合格',...values},files:{}});
const completed = () => ({
  appointmentAt:now,visits:[{departedAt:null,at:now,longitude:113,latitude:23,address:'隔离测试地址',staffId:'11111111-1111-4111-8111-111111111111',userId:'worker',outAt:null,outFile:null,signFile:null}],
  draft:{
    values:{equipmentConsistent:'一致',constructionResult:'合格',['subsystem:'+subsystemId]:'调试正常',
      trainingStart:'2026-12-15T08:00',trainingEnd:'2026-12-15T09:00'},
    files:{training:[debugFile],debugInspection:[debugFile],...requiredSubsystemPhotos},
  },done:['inspection','devices','training'],
});

module.exports={fixture,completed,now,debugFile,...load(root+'/server/modules/delivery/legacy/modules/ticket/debugging-execution.controller.ts')};
if(require.main===module)(async() => {
  // 对齐施工签到：不传照片、不先出发，保持权限及前置校验。
  let visitFixture = fixture({debugMode:'onsite',state:{appointmentAt:now}});
  await visitFixture.send({action:'sign',longitude:113,latitude:23});
  equal(visitFixture.state.visits.length,1);
  equal(visitFixture.state.visits[0].signFile,null);
  equal(visitFixture.state.visits[0].departedAt,null);
  equal(visitFixture.state.visits[0].address,'隔离测试地址');
  await rejects(visitFixture.send({action:'sign',longitude:113,latitude:23}),/重复签到/);
  visitFixture=fixture({debugMode:'onsite'});
  await rejects(visitFixture.send({action:'sign',longitude:113,latitude:23}),/预约/);
  visitFixture=fixture({debugMode:'onsite',state:{appointmentAt:now}});
  await rejects(visitFixture.send({action:'sign',longitude:113,latitude:23},'other'),/调试人员/);
  await visitFixture.send({action:'sign',longitude:113,latitude:23,file:debugFile});
  equal(visitFixture.state.visits[0].signFile,debugFile);
  visitFixture=fixture({debugMode:'remote',state:{appointmentAt:now}});
  equal((await visitFixture.get()).fields.debugMode,'onsite');
  await visitFixture.send({action:'save',draft:inspection()});
  equal(visitFixture.state.visits.length,0);
  await visitFixture.send({action:'sign',longitude:113,latitude:23});
  equal(visitFixture.state.visits.length,1);
  await visitFixture.send({action:'save',draft:inspection()});
  await visitFixture.send({action:'temporary',longitude:113,latitude:23,draft:inspection(),file:debugFile});
  await rejects(visitFixture.send({action:'save',draft:inspection()}),/再次签到/);
  await visitFixture.send({action:'sign',longitude:113.1,latitude:23.1});
  equal(visitFixture.state.visits.length,2);
  equal(visitFixture.state.draft.values,inspection().values);

  // Historical remote receipts remain valid and read-only without inventing site visits.
  const historical = fixture({needConstruction:false,debugMode:'remote',state:{...completed(),visits:[],receiptAt:now,customerToken:'existing-customer-token',reviewRequired:false}});
  historical.row.status='pending_customer_acceptance';
  const historicalState=structuredClone(historical.state);
  equal((await historical.get()).fields.debugMode,'onsite');
  equal(historical.state,historicalState);
  equal(historical.row.deliveryRevision,0);
  await rejects(historical.send({action:'save',draft:inspection()}),/已提交/);
  await historical.service.customer(historical.row.id,'existing-customer-token','customer');
  equal(historical.state.visits.length,0);
  equal(historical.state.customerToken,'existing-customer-token');
  equal(historical.row.currentNode,'acceptance');

  const unavailable = fixture({needConstruction:false,subsystems:[]});
  await rejects(unavailable.send({action:'task',task:'inspection',draft:inspection()}),/子系统档案不可用/);
  equal(unavailable.snapshots.length,0);

  let f = fixture({needConstruction:false});
  equal((await f.get()).inspectionContext.checklistStatus,'not_applicable');
  await f.send({action:'task',task:'inspection',draft:inspection()});
  equal(f.state.done,['inspection']);
  equal(f.snapshots.length,1);

  f = fixture({constructionExecution:construction.constructionStateSchema.parse({submittedAt:now})});
  equal((await f.get()).inspectionContext.checklistStatus,'legacy');
  await f.send({action:'task',task:'inspection',draft:inspection()});
  equal(f.state.done,['inspection']);
  f = fixture({constructionExecution:construction.constructionStateSchema.parse({submittedAt:now,checklistPolicyVersion:1})});
  equal((await f.get()).inspectionContext.checklistStatus,'missing');
  await rejects(f.send({action:'task',task:'inspection',draft:inspection()}),/施工检查清单/);
  equal(f.snapshots.length,0);
  await f.send({action:'save',draft:inspection()});
  equal(f.state.done,[]);

  f = fixture({constructionExecution:construction.constructionStateSchema.parse({
    submittedAt:now,checklistPolicyVersion:1,draft:{files:{checklist:[checklist]}},
  })});
  const doc = await f.get();
  equal(doc.inspectionContext.checklistStatus,'available');
  equal(doc.inspectionContext.files,[checklist]);
  equal(doc.state.draft.files.constructionInspection,undefined);
  await f.send({action:'task',task:'inspection',draft:inspection()});
  equal(f.state.done,['inspection']);
  const refresh = await f.get();
  equal(refresh.inspectionContext.files,[checklist]);
  const review = await f.get('reviewer',true);
  equal(review.inspectionContext.files,refresh.inspectionContext.files);
  await rejects(f.send({action:'save',draft:{...inspection(),files:{constructionInspection:[checklist]}}}),/不可上传或修改/);
  equal(f.snapshots.length,1);

  f = fixture({needConstruction:true,constructionStaffType:'provider_engineer',constructionExecution:construction.constructionStateSchema.parse({submittedAt:now})});
  equal((await f.get()).inspectionContext.constructionInternal,false);
  await rejects(f.send({action:'save',draft:inspection({constructionResult:'我司施工不合格',abnormalNote:'问题及整改措施'})}),/不可选择/);
  f = fixture({needConstruction:true,constructionStaffType:'internal_engineer',constructionExecution:construction.constructionStateSchema.parse({submittedAt:now})});
  equal((await f.get()).inspectionContext.constructionInternal,true);
  await f.send({action:'task',task:'inspection',draft:inspection({constructionResult:'我司施工不合格',abnormalNote:'问题及整改措施'})});
  equal(f.state.draft.values.abnormalNote,'问题及整改措施');

  f = fixture({needConstruction:true,constructionExecution:construction.constructionStateSchema.parse({submittedAt:now})});
  await rejects(f.send({action:'task',task:'inspection',draft:inspection({
    equipmentConsistent:'不一致',inconsistentNote:'   ',constructionResult:'非我司施工不合格',abnormalNote:'   ',
  })}),/不一致说明.*异常说明/);
  await f.send({action:'task',task:'inspection',draft:inspection({
    equipmentConsistent:'不一致',inconsistentNote:'设备增加',constructionResult:'非我司施工不合格',abnormalNote:'接线整改',
  })});
  equal(f.state.draft.values.inconsistentNote,'设备增加');
  equal(f.state.draft.values.abnormalNote,'接线整改');
  await f.send({action:'save',draft:inspection({inconsistentNote:'旧差异',abnormalNote:'旧异常'})});
  equal(f.state.draft.values.inconsistentNote,undefined);
  equal(f.state.draft.values.abnormalNote,undefined);
  equal((await f.get('reviewer',true)).state.draft.values,inspection().values);
  equal(f.state.done,[]);

  f = fixture({constructionExecution:construction.constructionStateSchema.parse({submittedAt:now,checklistPolicyVersion:1}),state:completed()});
  await rejects(f.send({action:'receipt'}),/施工检查清单/);
  equal(f.state.receiptAt,null);
  equal(f.snapshots.length,0);
  f = fixture({needConstruction:false,state:completed()});
  await f.send({action:'receipt'});
  equal(f.row.status,'pending_customer_acceptance');
  equal(typeof f.state.customerToken,'string');
  equal(f.state.done,['inspection','devices','training']);

  f = fixture({needConstruction:false,debugMode:'onsite'});
  await f.send({action:'save',draft:inspection()});
  equal(f.state.visits.length,0);
  f = fixture({needConstruction:false});
  await rejects(f.send({action:'save',draft:inspection()},'other'),/仅本工单调试人员/);
  await rejects(f.send({action:'save',revision:99,draft:inspection()}),/刷新/);
  equal(f.snapshots.length,0);
  f.fieldDoc.values.assistDebugStaffId='33333333-3333-4333-8333-333333333333';
  equal((await f.get('assistant')).canEdit,false);
  await rejects(f.send({action:'save',draft:inspection()},'assistant'),/仅本工单调试执行人员/);

  f = fixture({constructionExecution:construction.constructionStateSchema.parse({draft:{files:{checklist:[{...checklist,filePath:'construction/other-order/checklist.pdf'}]}}})});
  equal((await f.get()).inspectionContext.checklistStatus,'unavailable');
  await rejects(f.send({action:'task',task:'inspection',draft:inspection()}),/读取失败/);
  f = fixture({constructionExecution:{draft:{files:{checklist:[{name:'坏附件'}]}}}});
  equal((await f.get()).inspectionContext.checklistStatus,'unavailable');
  f = fixture({needConstruction:false,state:{...completed(),receiptAt:now}});
  await rejects(f.send({action:'save',draft:inspection()}),/已提交/);
  equal(f.snapshots.length,0);
  f = fixture({needConstruction:false,state:completed(),executionStaffType:'provider_engineer'});
  await f.send({action:'receipt'});
  const fixedToken = f.state.customerToken;
  equal(typeof fixedToken,'string');
  await rejects(f.service.customer(f.row.id,'wrong-token'),/无效/);
  await f.service.customer(f.row.id,fixedToken,'customer');
  equal(f.row.status,'pending_internal_acceptance');
  equal(f.state.done.includes('acceptance'),true);
  const firstConfirmationCount=f.snapshots.length;
  await f.service.customer(f.row.id,fixedToken,'customer');
  equal(f.snapshots.length,firstConfirmationCount);
  await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:false,note:'补齐资料'},'reviewer',true);
  equal(f.state.customerToken,fixedToken);
  equal(f.state.customerAt,null);
  equal(f.state.customerEvaluation,null);
  equal(f.state.receiptAt,null);
  equal(f.state.done.includes('acceptance'),false);
  equal((await f.service.customer(f.row.id,fixedToken)).receivedAt,null);
  const early=await f.service.confirmCustomer(f.row.id,fixedToken,{resolved:'未解决',serviceAttitudeRating:4,serviceTimelinessRating:5,technicalLevelRating:3,clarityRating:2,comment:'调试服务满意'},{userId:'customer',submitterAccount:'customer',submitterPhone:'13800000000',submitterLoginProvider:'wechat'});
  equal(early.receivedAt!==null,true);
  equal(early.evaluation.resolved,'未解决');
  equal(early.evaluation.serviceAttitudeRating,4);
  equal(early.evaluation.comment,'调试服务满意');
  equal(early.evaluation.submitterPhone,'13800000000');
  equal(f.row.status,'pending_debugging');
  await f.send({action:'receipt'});
  equal(f.state.customerToken,fixedToken);
  equal(f.row.status,'pending_internal_acceptance');
  await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:true,note:''},'reviewer',true);
  equal(f.row.currentNode,'acceptance');
  equal((await f.service.customer(f.row.id,fixedToken)).receivedAt,f.state.customerAt);
  const approvedCount=f.snapshots.length;
  await f.service.customer(f.row.id,fixedToken,'customer');
  equal(f.snapshots.length,approvedCount);
  equal(f.state.customerToken,fixedToken);
  const earlyQr=fixture({needConstruction:false,state:{appointmentAt:now}});
  equal(earlyQr.state.customerToken,null);
  const revisionBeforeQr=earlyQr.row.deliveryRevision;
  await earlyQr.send({action:'qr'});
  equal(typeof earlyQr.state.customerToken,'string');
  equal(earlyQr.row.deliveryRevision,revisionBeforeQr);
  const earlyView=await earlyQr.service.customerView(earlyQr.row.id,earlyQr.state.customerToken);
  equal(earlyView.ready,true);
  equal(earlyView.receivedAt,null);
  for (const acceptanceRequirement of ['online','offline_ours','offline_customer','none']) {
    for (const needConstruction of [true,false]) {
      for (const executionStaffType of ['internal_engineer','provider_engineer']) {
        const current=fixture({needConstruction,state:completed(),executionStaffType,
          constructionExecution:construction.constructionStateSchema.parse({draft:{files:{checklist:[checklist]}}})});
        current.fieldDoc.source.acceptanceRequirement=acceptanceRequirement;
        // Construction evaluation is a separate persisted record and never completes debugging.
        current.row.constructionExecution.customerReceivedAt=now;
        equal(current.state.customerAt,null);
        await current.send({action:'receipt'});
        const token=current.state.customerToken;
        equal((await current.service.customer(current.row.id,token)).ready,true);
        await current.service.customer(current.row.id,token,'customer');
        equal(current.state.done.includes('acceptance'),true);
        equal(!!current.state.customerAt,true);
        equal(current.row.constructionExecution.customerReceivedAt,now);
        equal((await current.service.customer(current.row.id,token)).ready,true);
        equal(current.row.status,executionStaffType==='provider_engineer'?'pending_internal_acceptance':
          ['offline_ours','none'].includes(acceptanceRequirement)?'completed':'pending_acceptance');
        const writes=current.snapshots.length;
        await current.service.customer(current.row.id,token,'customer');
        equal(current.snapshots.length,writes);
      }
    }
  }
  console.log(`PASS: ${checks} real debugging service assertions with isolated persistence, construction evidence, permissions, lifecycle and review readback`);
})().catch(error => {console.error(error);process.exitCode=1;});
