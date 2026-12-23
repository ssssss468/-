const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(fs.existsSync(root + '/node_modules/typescript')
  ? root + '/node_modules/typescript'
  : root + '/node_modules/.pnpm/typescript@5.9.3/node_modules/typescript');
const tables = Object.fromEntries(['ticket', 'ticketExecRecord', 'ticketLog', 'sysParam'].map(name => [
  name, new Proxy({table:name},{get:(target,key)=>key==='table'?name:{table:name,key}}),
]));
const decorator = () => () => {};
class BusinessError extends Error {}
class ConflictError extends BusinessError { getStatus() { return 409; } }
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = new Module(file,module);
  cache.set(file,loaded);
  loaded.paths = Module._nodeModulePaths(root);
  const native = loaded.require.bind(loaded);
  loaded.require = name => {
    if (name==='@nestjs/common') return {Optional:decorator,Inject:decorator,Injectable:decorator,BadRequestException:BusinessError,ForbiddenException:BusinessError,ConflictException:ConflictError,NotFoundException:BusinessError};
    if (name==='@lark-apaas/fullstack-nestjs-core') return {};
    if (name==='drizzle-orm') return {
      and:(...parts)=>({kind:'and',parts}),eq:(column,value)=>({kind:'eq',column,value}),
      inArray:(column,values)=>({kind:'in',column,values}),sql:(strings,...values)=>({kind:'sql',strings,values}),
    };
    if (name.endsWith('/database/schema')) return tables;
    if (name==='@shared/delivery-source/api.interface') return load(root+'/shared/delivery-source/construction-execution.ts');
    if (name.startsWith('@shared/')) return load(root+'/shared/'+name.slice(8)+'.ts');
    if (name.startsWith('.')) return file.includes(path.sep+'shared'+path.sep)
      ? load(path.resolve(path.dirname(file),name)+'.ts') : {};
    return native(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,file);
  return loaded.exports;
}
const source = load(root+'/shared/delivery-source/construction-execution.ts');
const fieldsSource = load(root+'/shared/delivery-source/delivery-fields.ts');
const {ConstructionExecutionService} = load(root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts');
const submittedAt = '2026-12-16T08:10:13.154Z';
const actor = 'reviewer';
const workerId = '11111111-1111-4111-8111-111111111111';
const debuggerId = '22222222-2222-4222-8222-222222222222';
function fixture(options={}) {
  const state=source.constructionStateSchema.parse({
    submittedAt,
    review:{result:'pending'},
    submissions:[{submittedAt,sourceUrl:'https://example.invalid/isolated',budget:[],draft:source.constructionDraftSchema.parse({}),review:{result:'pending'}}],
  });
  const row={id:'isolated-review',ticketType:'delivery',ticketNo:'SC-ISOLATED',title:'隔离施工审核',currentNode:'construction',status:'pending_internal_acceptance',deliveryRevision:3,updatedAt:new Date(),handlerStaffId:workerId,deliveryFields:fieldsSource.deliveryFieldValuesSchema.parse({constructionStaffId:workerId,debugStaffId:debuggerId}),constructionExecution:state};
  const data={ticket:[row],ticketExecRecord:[],ticketLog:[],sysParam:[]};
  const effects={reviewEnqueues:[],acceptancePlans:0,acceptanceEnqueues:0,acceptanceNotifies:0,writes:0,casConflict:false,rowReads:0};
  const matches=(record,condition)=>{
    if (!condition) return true;
    if (condition.kind==='and') return condition.parts.every(part=>matches(record,part));
    if (condition.kind==='eq') return record[condition.column.key]===condition.value;
    if (condition.kind==='in') return condition.values.includes(record[condition.column.key]);
    if (condition.kind==='sql') return (record.deliveryRevision??0)===condition.values.at(-1);
    throw Error('unexpected condition');
  };
  const db={
    select:selection=>({from:table=>{
      let condition;
      const query={
        where:next=>{condition=next;return query;},
        orderBy:()=>query,
        limit:async count=>data[table.table].filter(record=>matches(record,condition)).slice(0,count).map(record=>Object.fromEntries(Object.entries(selection).map(([name,column])=>[name,record[column.key]]))),
      };
      return query;
    }}),
    update:table=>({set:patch=>({where:condition=>({returning:async()=>{
      if(effects.casConflict)return [];
      const records=data[table.table].filter(record=>matches(record,condition));
      records.forEach(record=>Object.assign(record,structuredClone(patch)));
      effects.writes+=records.length;
      return records.map(record=>({id:record.id}));
    }})})}),
    transaction:async action=>{
      const previous=structuredClone(row);
      const enqueues=effects.reviewEnqueues.length;
      try{return await action(db);}catch(error){Object.keys(row).forEach(key=>delete row[key]);Object.assign(row,previous);effects.reviewEnqueues.length=enqueues;throw error;}
    },
  };
  const service=new ConstructionExecutionService(db,{
    getTicketOrThrow:async()=>{
      effects.rowReads++;
      options.onRead?.(effects.rowReads,row);
      return structuredClone(row);
    },
    writeLog:async(id,action,content,user)=>data.ticketLog.push({id:String(data.ticketLog.length),ticketId:id,action,content,user}),
  },{
    get:async()=>({debugMode:options.debugMode??'onsite',source:{acceptanceRequirement:options.acceptance??'offline_customer'},values:row.deliveryFields}),
  },{},{
    plan:async()=>{effects.acceptancePlans++;return {userId:'acceptor',staffId:'acceptor',requirement:options.acceptance??'offline_customer'};},
    enqueue:async()=>{effects.acceptanceEnqueues++;},
    notify:async()=>{effects.acceptanceNotifies++;},
  },{parse:async()=>({items:[]})},{progress:async()=>{},deliver:async()=>{}});
  // Keep the fixture aligned with the optional review notifier injection.
  service.reviews = {
    requireReviewer: async user => { if (user !== actor) throw new BusinessError('仅施工审核群成员可审核'); },
    enqueue: async (database, original, kind, reason) => effects.reviewEnqueues.push({kind, reason, handlerStaffId: original.handlerStaffId}),
    flush: async () => {},
  };
  const review=(approve,reason='',revision=row.deliveryRevision,user=actor)=>service.review(row.id,{approve,reason,revision},user);
  const info=()=>service.reviewInfo(row.id,actor);
  return {row,data,effects,service,review,info};
}
let checks=0;
async function check(name,action){await action();checks++;console.log('PASS '+name);}
const template={submitterAccount:'隔离客户',submitterPhone:'13800000000',submitterLoginProvider:'wechat',contactName:'隔离客户',contactPhone:'13800000000',qualityRating:5,serviceRating:5,efficiencyRating:4,comment:'服务周到',additionalComment:'',signatureData:'data:image/png;base64,fixture',evaluationDate:'2026-12-16',acceptanceNormal:'是',acceptor:'隔离客户',acceptanceAt:'2026-12-16T10:20:00+08:00',acceptanceResult:'验收合格',handoverNote:'已移交使用说明',acceptanceMinutes:'10'};
(async()=>{
 for(const debugMode of ['none','onsite']) for(const acceptance of ['online','offline_customer','offline_ours','none']) await check(debugMode+'/'+acceptance+' has independent evaluation and only advances on actual customer submission',async()=>{
  const test=fixture({debugMode,acceptance});
  const before=await test.service.get(test.row.id);
  assert.equal(before.needsCustomer,true);
  assert.equal(before.customerIncludesAcceptance,debugMode==='none'&&acceptance==='offline_ours');
  await test.review(true);
  assert.equal(test.row.currentNode,'construction');assert.equal(test.row.status,'pending_customer_acceptance');assert.equal(test.row.constructionExecution.completedAt,null);
  const token=test.row.constructionExecution.customerToken;assert.match(token,/^[a-f0-9]{64}$/);
  const view=await test.service.customerView(test.row.id,token);assert.equal(view.ready,true);assert.equal(view.includesAcceptance,before.customerIncludesAcceptance);
  const response=await test.service.confirmCustomer(test.row.id,token,before.customerIncludesAcceptance?template:{comment:'施工服务已确认',acceptanceResult:'不应混入评价',qualityRating:5,serviceRating:5,efficiencyRating:4});
  assert(response.receivedAt);assert.equal(test.row.constructionExecution.completedAt,response.receivedAt);
  assert.equal(response.evaluation.comment,before.customerIncludesAcceptance?template.comment:'施工服务已确认');
  assert.equal(response.evaluation.acceptanceResult,before.customerIncludesAcceptance?'验收合格':'');
  if(debugMode==='onsite'){assert.equal(test.row.currentNode,'debugging');assert.equal(test.row.status,'pending_subsystem');assert.equal(test.effects.acceptancePlans,0);}
  else if(['offline_ours','none'].includes(acceptance)){assert.equal(test.row.status,'completed');assert(test.row.closedAt);assert.equal(test.effects.acceptancePlans,0);}
  else {assert.equal(test.row.currentNode,'acceptance');assert.equal(test.row.status,'pending_acceptance');assert.equal(test.effects.acceptanceEnqueues,1);assert.equal(test.effects.acceptanceNotifies,1);}
  const writes=test.effects.writes,logs=test.data.ticketLog.length,revision=test.row.deliveryRevision;
  await test.service.confirmCustomer(test.row.id,token,{comment:'重复请求不得覆盖'});
  assert.equal(test.effects.writes,writes);assert.equal(test.data.ticketLog.length,logs);assert.equal(test.row.deliveryRevision,revision);assert.equal((await test.service.customerView(test.row.id,token)).evaluation.comment,response.evaluation.comment);
 });
 await check('template acceptance validates real existing fields without writing invalid input',async()=>{
  const test=fixture({debugMode:'none',acceptance:'offline_ours'});await test.review(true);const token=test.row.constructionExecution.customerToken;const before=structuredClone(test.row);
  for(const input of [{},{...template,qualityRating:null},{...template,serviceRating:null},{...template,efficiencyRating:null},{...template,acceptor:''},{...template,acceptanceNormal:'否'},{...template,acceptanceAt:'bad-time'},{...template,acceptanceMinutes:'0'},{...template,acceptanceMinutes:'Infinity'},{...template,acceptanceResult:''},{...template,handoverNote:''},{...template,comment:'字'.repeat(4001)}]) {
   await assert.rejects(test.service.confirmCustomer(test.row.id,token,input));assert.deepEqual(test.row,before);
  }
  const view=await test.service.confirmCustomer(test.row.id,token,template);assert.deepEqual(view.evaluation,template);
 });
 await check('fixed QR survives reject and customer can submit without approval gating',async()=>{
  const test=fixture();await test.review(true);const token=test.row.constructionExecution.customerToken;
  await test.review(false,'施工影像整改');assert.equal(test.row.constructionExecution.customerToken,token);
  assert.equal((await test.service.customerView(test.row.id,token)).ready,true);
  await test.service.confirmCustomer(test.row.id,token,{contactName:'提前填写',qualityRating:5,serviceRating:5,efficiencyRating:5});
  assert.equal(test.row.constructionExecution.customerToken,token);
  await test.service.confirmCustomer(test.row.id,token,{qualityRating:5,serviceRating:5,efficiencyRating:5});assert(test.row.constructionExecution.customerReceivedAt);
 });
 await check('early QR is stable and does not submit or advance, while legacy completed rows remain untouched',async()=>{
  const test=fixture();test.service.briefing={requireWorker:async()=>{}};
  test.row.status='in_progress';test.row.constructionExecution.submittedAt=null;test.row.constructionExecution.review=null;
  const send=()=>test.service.command(test.row.id,{action:'qr',revision:test.row.deliveryRevision},'worker');await send();const token=test.row.constructionExecution.customerToken;await send();assert.equal(test.row.constructionExecution.customerToken,token);assert.equal(test.row.status,'in_progress');assert.equal(test.row.constructionExecution.submittedAt,null);
  assert.equal((await test.service.customerView(test.row.id,token)).ready,true);
  test.row.currentNode='acceptance';test.row.status='completed';test.row.constructionExecution.completedAt=submittedAt;
  const before=structuredClone(test.row),writes=test.effects.writes;const doc=await test.service.get(test.row.id);assert.equal(doc.needsCustomer,true);assert.equal(doc.state.customerReceivedAt,null);assert.deepEqual(test.row,before);assert.equal(test.effects.writes,writes);
  await assert.rejects(send(),/当前不能办理/);
 });
 await check('cross-node and unapproved customer evaluation remain accepted; invalid token and cancelled order stay blocked',async()=>{
  for(const currentNode of ['debugging','acceptance']) {const test=fixture();await test.review(true);const token=test.row.constructionExecution.customerToken;test.row.currentNode=currentNode;assert.equal((await test.service.customerView(test.row.id,token)).ready,true);await test.service.confirmCustomer(test.row.id,token,{contactName:'跨节点客户',qualityRating:5,serviceRating:5,efficiencyRating:5});}
  const test=fixture();await test.review(true);const token=test.row.constructionExecution.customerToken;
  await assert.rejects(test.service.confirmCustomer(test.row.id,'0'.repeat(64),{}),/链接无效/);
  test.row.constructionExecution.review.result='pending';await test.service.confirmCustomer(test.row.id,token,{contactName:'未审核客户',qualityRating:5,serviceRating:5,efficiencyRating:5});
  test.row.status='cancelled';await assert.rejects(test.service.customerView(test.row.id,token),/链接无效/);
 });
 await check('atomic revision conflict leaves customer result, flow and notifications untouched',async()=>{
  const test=fixture({debugMode:'none',acceptance:'offline_customer'});await test.review(true);const token=test.row.constructionExecution.customerToken;const before=structuredClone(test.row);test.effects.casConflict=true;await assert.rejects(test.service.confirmCustomer(test.row.id,token,{qualityRating:5,serviceRating:5,efficiencyRating:5}),error=>error.getStatus?.()===409);assert.deepEqual(test.row,before);assert.equal(test.effects.acceptanceEnqueues,0);assert.equal(test.effects.acceptanceNotifies,0);
 });
 await check('QR scan submission is anonymous and wired to the customer page',async()=>{
  const controller=fs.readFileSync(root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.controller.ts','utf8');
  const page=fs.readFileSync(root+'/client/src/app.tsx','utf8');
  assert.match(controller,/@Post\(':id\/:token'\)\s*\n\s*confirm/);
  assert.doesNotMatch(controller,/@Post\(':id\/:token'\)\s*\n\s*@NeedLogin/);
  assert.match(page,/delivery\/construction-acceptance\/:id\/:token/);
 });
 await check('微信/企业微信身份快照字段接入评价记录',async()=>{
  const controller=fs.readFileSync(root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.controller.ts','utf8');
  const schema=fs.readFileSync(root+'/shared/delivery-source/construction-execution.ts','utf8');
  assert.match(controller,/submitterAccount/); assert.match(controller,/submitterPhone/); assert.match(controller,/submitterLoginProvider/);
  assert.match(schema,/submitterAccount/); assert.match(schema,/submitterPhone/); assert.match(schema,/submitterLoginProvider/);
 });
 console.log('PASS '+checks+' construction customer evaluation service scenarios');
})().catch(error=>{console.error(error);process.exitCode=1;});
