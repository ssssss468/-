require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { MobileWorkController } = require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.controller.js');
const { relatedSurveyApprovalDetail, relatedSurveyApprovalItems } = require('../dist/shared/delivery-source/survey-approvals');
const { PgDialect } = require('drizzle-orm/pg-core');
const { TicketSupportService } = require('../dist/server/modules/delivery/legacy/modules/ticket/ticket-support.service.js');
test('H5审批服务保留运行时依赖注入类型',()=>{
 const {DeliverySurveyApprovalService}=require('../dist/server/modules/delivery/survey-approval.service.js');
 assert.equal(Reflect.getMetadata('design:paramtypes',MobileWorkController)[8],DeliverySurveyApprovalService);
});

test('管理列表直接返回本单服务地址，历史或异常字段回退已有地址且不阻塞读取', async () => {
  let fields = {serviceAddress: '本单最新服务地址'};
  const chain = {from: () => chain, leftJoin: () => chain, where: async () => [
    {ticketId: 'ticket-list', projectId: null, deliveryFields: fields},
  ]};
  const service = new TicketSupportService({select: () => chain});
  service.loadNameMaps = async () => ({projectName: new Map(),customerName: new Map(),staffName: new Map(),providerName: new Map()});
  const row = {id: 'ticket-list',ticketType: 'delivery',ticketNo: 'QA',createdAt: new Date(),
    projectId: null,customerId: null,handlerStaffId: null,providerId: null,serviceAddress: '历史保存地址'};
  assert.equal((await service.mapTicketItems([row]))[0].serviceAddress, '本单最新服务地址');
  fields = {serviceAddress: 123, legacyUnrelated: true};
  assert.equal((await service.mapTicketItems([row]))[0].serviceAddress, '历史保存地址');
  fields = null;
  assert.equal((await service.mapTicketItems([row]))[0].serviceAddress, '历史保存地址');
});

test('本人上下文使用真实绑定人员并保留管理权限边界，未绑定不返回演示身份', async () => {
  let actor = 'real-staff';
  const db = {select: () => ({from: () => ({where: () => ({limit: async () => [{name: '真实人员'}]})})})};
  const controller = new MobileWorkController(db, {actor: async userId => {
    assert.equal(userId, 'current-user');
    return actor;
  }}, {}, {}, {}, {});
  const context = roles => controller.context({userContext: {userId: 'current-user', roles}});
  assert.deepEqual(await context(['aiservice_admin']), {
    userId: 'current-user', staffId: 'real-staff', staffName: '真实人员', canManage: true,
  });
  assert.equal((await context(['delivery_manager'])).canManage, true);
  assert.equal((await context([])).canManage, false);
  actor = null;
  assert.deepEqual(await context([]), {
    userId: 'current-user', staffId: null, staffName: null, canManage: false,
  });
});

test('本人任务列表给手机卡片提供实际施工时间和联系人，旧单保留联系人且不查询整单来源', async () => {
  const staffId = '22222222-2222-4222-8222-222222222222';
  const row = {
    id: '11111111-1111-4111-8111-111111111111', ticketType: 'delivery', ticketNo: 'SC-SUMMARY',
    projectId: 'project', currentNode: 'construction', status: 'pending_construction',
    needConstruction: true, dispatchMode: 'none', handlerStaffId: staffId,
    serviceAddress: '测试服务地址', contactName: '历史联系人', createdAt: new Date('2026-12-16T00:00:00Z'),
    deliveryFields: { constructionStaffId: staffId, parkingContact: '本单联系人', plannedConstructionStart: '2026-12-17T02:30:00Z' },
  };
  let actor = staffId;
  const controller = new MobileWorkController(
    { select: () => ({ from: () => ({ where: (condition) => {
      const query = { orderBy: () => ({limit: async () => [row]}) };
      return Array.isArray(condition) ? Object.assign(async () => [row], query) : query;
    } }) }) },
    { actor: async () => actor },
    { mapTicketItems: async () => [{ projectName: '测试项目' }] },
    { get: async () => { throw Error('List should not fetch full project/Base document'); } },
    { candidateIds: async () => [], plannedTasks: async () => new Map() },
    {},
    { permissionsForStaff: async () => new Set(), ticketActions: async () => [] },
  );
  const request = { userContext: { userId: 'test-user' } };
  const [current] = await controller.list(request);
  assert.deepEqual(current.info, { parkingContact: '本单联系人', plannedConstructionStart: '2026-12-17T02:30:00Z' });
  assert(current.tasks.some(task => task.id === 'construction'));
  row.deliveryFields = { constructionStaffId: staffId };
  const [historical] = await controller.list(request);
  assert.deepEqual(historical.info, { parkingContact: '历史联系人', plannedConstructionStart: null });
  actor = 'unassigned-person';
  assert.deepEqual(await controller.list(request), []);
});

test('验收候选工单使用逐个 UUID 参数，空候选不扩大列表范围', async () => {
  const ids = [
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
  ];
  let candidates = ids;
  let query;
  const db = {select: selection => ({from: () => ({where: condition => {
    query = new PgDialect().sqlToQuery(condition);
    if (selection?.payload) return Object.assign(async () => [], {orderBy: () => ({limit: async () => []})});
    return {orderBy: () => ({limit: async () => []})};
  }})})};
  const controller = new MobileWorkController(
    db, {actor: async () => null}, {}, {},
    {candidateIds: async () => candidates}, {},
    {permissionsForStaff: async () => new Set(), ticketActions: async () => []},
  );
  assert.deepEqual(await controller.list({userContext: {userId: 'owner'}}), []);
  assert(!query.sql.includes('ANY(('));
  assert.match(query.sql, /\bin \(\$2, \$3\)/i);
  assert.deepEqual(query.params.slice(-2), ids);
  candidates = [];
  await controller.list({userContext: {userId: 'owner'}});
  assert.match(query.sql, /\bfalse\b/i);
});

test('本人列表批量投影名称和验收任务，不逐单读取完整工单',async()=>{
 const actor='22222222-2222-4222-8222-222222222222';
 const rows=Array.from({length:12},(_,i)=>({id:'ticket-'+i,ticketType:'delivery',ticketNo:'SC-'+i,projectId:'project',currentNode:'construction',status:'pending_construction',needConstruction:true,dispatchMode:'onsite',handlerStaffId:actor,deliveryFields:{constructionStaffId:actor,debugStaffId:actor},createdAt:new Date('2026-12-16T00:00:00Z')}));
 let nameBatches=0,taskBatches=0;
 const db={select: selection => ({from:()=>({where:condition=> {
  const query={orderBy:()=>({limit:async()=>rows})};
  return selection?.payload ? Object.assign(async()=>[], query) : query;
 }})})};
 const support={mapTicketItems:async input=>{nameBatches++;return input.map(row=>({id:row.id,projectName:'项目'+row.id}));}};
 const acceptance={candidateIds:async()=>rows.map(r=>r.id),plannedTask:async()=>{throw Error('逐单验收读取导致列表变慢');},plannedTasks:async input=>{taskBatches++;return new Map(input.map(r=>[r.id,{id:'acceptance',label:'验收任务',complete:false,progress:'待验收'}]));}};
 const controller=new MobileWorkController(db,{actor:async()=>actor},support,{},acceptance,{},{permissionsForStaff:async()=>new Set(),ticketActions:async()=>[]});
 const result=await controller.list({userContext:{userId:'user'}});
 assert.equal(result.length,12);assert.equal(nameBatches,1);assert.equal(taskBatches,1);
 assert.deepEqual(result.map(r=>r.id),rows.map(r=>r.id));assert(result.every(r=>r.tasks.length===3));
});

test('列表并发投影限制同时读取数量并保留输入顺序',async()=>{
 const {mapConcurrent}=require('../dist/server/modules/delivery/map-concurrent.js');let active=0,peak=0;
 const input=Array.from({length:19},(_,i)=>i);
 const result=await mapConcurrent(input,4,async i=>{active++;peak=Math.max(peak,active);await new Promise(resolve=>setTimeout(resolve,(i%3)*2));active--;return i;});
 assert.deepEqual(result,input);assert.equal(peak,4);
 assert.deepEqual(await mapConcurrent([],4,async()=>{throw Error('empty callback')}),[]);
});

test('H5内部人员详情注入关联勘察单；外部人员响应不含审批数据',async()=>{
 const staffId='22222222-2222-4222-8222-222222222222';
 const providerId='33333333-3333-4333-8333-333333333333';
 const row={id:'ticket',ticketType:'delivery',ticketNo:'SC-SURVEY',projectId:'project',currentNode:'construction',status:'pending_construction',needConstruction:true,dispatchMode:'none',handlerStaffId:staffId,deliveryFields:{constructionStaffId:staffId,debugStaffId:providerId},createdAt:new Date('2026-12-21T00:00:00Z'),contactName:'',contactPhone:'',serviceAddress:''};
 const readonlyDetails={version:1,sections:[{key:'base',title:'基础信息',fields:[{key:'contractNo',label:'销售合同',value:'DOC-1'}]}],materialRows:[]};
 const doc={values:{constructionStaffId:staffId,debugStaffId:providerId,assistDebugStaffId:''},readonlyDetails,source:{},subsystems:[],materialRows:[],missingFields:[],providerStaffNames:{debugExternal:true}};
 const approval={contractNo:'DOC-1',state:'matched',message:'',approvals:[{recordId:'recA',applicationNo:'KC-1',url:'https://feishu.cn/approval',flowName:'勘察审批',status:'已通过',opportunityId:'recOpportunity',opportunityName:'项目商机',opportunityNo:'SJ-1'}]};
 let queriedProvider=false;
 const providerRows=[{staffType:'provider_engineer'}];
 const db={select:()=>({from:()=>({where:()=>{
  const chain={limit:async()=>{queriedProvider=true;return providerRows;},then:(resolve,reject)=>Promise.resolve(providerRows).then(resolve,reject)};
  return chain;
 }})})};
 const surveyApprovals={safeForContract:async()=>{throw Error('external must not query approvals');}};
 const briefing={actor:async()=>staffId};
 const support={getTicketOrThrow:async()=>row,loadStaffNames:async()=>new Map()};
 const permission={permissionsForStaff:async()=>new Set(['delivery_debugging:external_view']),ticketActions:async()=>[]};
 const controller=new MobileWorkController(db,briefing,support,{get:async()=>doc},{plannedTask:async()=>null},{},permission,undefined,surveyApprovals);
 const result=await controller.detail('ticket',{userContext:{userId:'external-user',roles:[]}});
 assert.equal(queriedProvider,true);
 assert.equal('relatedSurvey' in result.info.readonlyDetails.sections[0].fields,false);
 assert.equal(result.info.contractNo,undefined);
 assert.equal(result.info.readonlyDetails.sections[0].fields[0].value,'DOC-1');

 const internalRows=[{staffType:'internal_engineer'}];
 const internalDb={select:()=>({from:()=>({where:()=>{
  const chain={limit:async()=>internalRows,then:(resolve,reject)=>Promise.resolve(internalRows).then(resolve,reject)};
  return chain;
 }})})};
 const internalSurvey={safeForContract:async id=>{assert.equal(id,'contract');return approval;}};
 const internal=new MobileWorkController(internalDb,briefing,support,{get:async()=>({...doc,contractId:'contract'})},{plannedTask:async()=>null},{},permission,undefined,internalSurvey);
 row.contractId='contract';
 const internalResult=await internal.detail('ticket',{userContext:{userId:'internal-user',roles:[]}});
 const field=internalResult.info.readonlyDetails.sections[0].fields.find(item=>item.key==='relatedSurvey');
 assert.equal(field.value,relatedSurveyApprovalDetail(approval));
 assert.deepEqual(field.items,relatedSurveyApprovalItems(approval));
});
