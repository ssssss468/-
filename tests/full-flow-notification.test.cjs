// Reuses the existing delivery-task-routing fixture seam: actual services,
// isolated database/auth/bot boundaries. No network or production messages.
require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const resolve = Module._resolveFilename;
Module._resolveFilename = function(name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = path.resolve(__dirname, '../dist/shared', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
const {getTableName} = require('drizzle-orm');
const {PgDialect} = require('drizzle-orm/pg-core');
const {AcceptanceExecutionService} = require('../dist/server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.js');
const {DebugTaskNotificationService} = require('../dist/server/modules/delivery/debug-task-notification.service.js');
const {ConstructionReviewNotificationsService} = require('../dist/server/modules/delivery/legacy/modules/ticket/construction-review-notifications.service.js');
const {DebuggingReviewNotificationsService} = require('../dist/server/modules/delivery/legacy/modules/ticket/debugging-review-notifications.service.js');
const {readDeliveryFieldValues} = require('../dist/shared/delivery-source/delivery-fields.js');
const {DEFAULT_REVIEW_CHATS} = require('../dist/server/modules/delivery/legacy/modules/ticket/review-chat-config.js');
const id = '11111111-1111-4111-8111-111111111111';
const staffId = '22222222-2222-4222-8222-222222222222';
const user = '1879439246345450';
function database(seed) {
  const data = {dly_ticket:[], dly_staff:[], dly_sys_param:[], dly_ticket_log:[], ...seed};
  const dialect = new PgDialect();
  const prop = key => key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  const predicates = [];
  function matches(row, predicate) {
    if (!predicate) return true;
    const q = dialect.sqlToQuery(predicate);
    predicates.push(q.sql);
    for (const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)) {
      if (row[prop(m[1])] !== q.params[+m[2] - 1]) return false;
    }
    for (const m of q.sql.matchAll(/"([a-z_]+)"\s+LIKE\s+\$(\d+)/g)) {
      if (!row[prop(m[1])]?.startsWith(q.params[+m[2] - 1].replace(/%.*$/, ''))) return false;
    }
    if (q.sql.includes("->>'state'") || q.sql.includes("->>'alert'")) {
      const job=JSON.parse(row.paramValue);
      if(q.sql.includes("->>'state'='sending'") && job.state!=='sending') return false;
      if(q.sql.includes("->>'alert'='sending'") && job.alert!=='sending') return false;
      if(q.sql.includes("->>'state'='pending'")) {
        const alertEligible=q.sql.includes("->>'terminal'='unbound_identity'") &&
          job.state==='failed' && job.terminal==='unbound_identity' && job.alert==null;
        if(job.state!=='pending' && !alertEligible) return false;
      }
      if(q.sql.includes("->>'card'<>'sent'") && job.card==='sent') return false;
    }
    if (q.sql.includes("->>'requirement'<>'online'") && JSON.parse(row.paramValue).requirement === 'online') return false;
    return true;
  }
  const db = {data, predicates};
  db.select = () => ({from:table => {
    let predicate, limit = Infinity;
    const b = {where:p => (predicate=p,b), limit:n => (limit=n,b),
      then:(ok,no) => Promise.resolve(data[getTableName(table)].filter(row => matches(row,predicate)).slice(0,limit).map(row => structuredClone(row))).then(ok,no)};
    return b;
  }});
  db.insert = table => ({values:value => {
    const run = () => {
      const rows = data[getTableName(table)];
      if (!value.paramKey || !rows.some(row => row.paramKey === value.paramKey)) rows.push({id:'fixture-'+rows.length,...structuredClone(value)});
    };
    return {onConflictDoNothing:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};
  }});
  db.update = table => ({set:patch => ({where:predicate => {
    const run = () => {
      const rows = data[getTableName(table)].filter(row => matches(row,predicate));
      for (const row of rows) Object.assign(row,structuredClone(patch));
      return rows.map(row=>({id:row.id}));
    };
    return {returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};
  }})});
  return db;
}
function fixture(requirement='online') {
  const row = {id,ticketNo:'SC-ISOLATED',title:'隔离通知回归',ticketType:'delivery',projectId:'project',status:'pending_acceptance',currentNode:'acceptance',
    dispatchMode:'onsite',deliveryRevision:7,createdBy:user,updatedBy:user,deliveryFields:readDeliveryFieldValues({constructionStaffId:staffId,debugStaffId:staffId,projectManagerStaffId:staffId,subsystemIds:['base:recFixture'],operatorInfo:'运营方/管理方'})};
  const db = database({dly_ticket:[row],dly_staff:[{id:staffId,status:'active',name:'苏柳方',platformUserId:user}]});
  const fields = {get:async()=>({values:row.deliveryFields,source:{acceptanceRequirement:requirement},projectName:'隔离项目'}),resolveManager:async()=>({staffId})};
  const calls=[],authCalls=[];
  const bot = {associationCard:async(...args)=>(calls.push(args),{message_id:'om_isolated'}),groupMember:async()=>true};
  const auth = {getBatchLarkUserIds:async users=>(authCalls.push(users),['lark-self'])};
  const acceptance = new AcceptanceExecutionService(db,fields,bot,auth);
  return {row,db,fields,bot,auth,calls,authCalls,acceptance};
}
for (const card of ['pending','failed','sending']) {
  test(`线上验收 ${card} 任务直接通知与补发均零卡、零身份查询，任务仍可办理`,async()=>{
    const f=fixture(),plan=await f.acceptance.plan(id);
    await f.acceptance.enqueue(f.db,id,plan,user);
    const saved=f.db.data.dly_sys_param[0];
    saved.paramValue=JSON.stringify({...JSON.parse(saved.paramValue),card,attempts:card==='failed'?2:0});
    const before=saved.paramValue;
    await f.acceptance.notify(id);
    await f.acceptance.retryPending();
    assert.equal(f.calls.length,0);
    assert.equal(f.authCalls.length,0);
    assert.equal(saved.paramValue,before);
    assert.equal((await f.acceptance.get(id,user)).canEdit,true);
    assert.equal(f.row.status,'pending_acceptance');
  });
}
test('线上旧任务超过100条不挤占线下客户模板重试批次，线下卡直达本人且不重复',async()=>{
  const f=fixture('offline_customer');
  for(let i=0;i<105;i++) f.db.data.dly_sys_param.push({paramKey:'delivery-acceptance-task:online-'+i,paramValue:JSON.stringify({requirement:'online',state:'pending',card:'failed',attempts:1})});
  const plan=await f.acceptance.plan(id);
  await f.acceptance.enqueue(f.db,id,plan,user);
  await f.acceptance.retryPending();
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'lark-self');
  assert.equal(f.calls[0][3],'user_id');
  assert.match(f.calls[0][1].elements[1].actions[0].url,new RegExp(id+'\\?category=acceptance'));
  await f.acceptance.notify(id);
  assert.equal(f.calls.length,1);
});
test('施工调试兼任：待施工已给本人发卡，签到后重新检查不重复发，失败重试仍到本人',async()=>{
  const f=fixture();
  f.row.currentNode='construction';f.row.status='pending_construction';
  const service=new DebugTaskNotificationService(f.db,f.bot,f.auth);
  await service.queueCurrent(id,user);
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0][0],'lark-self');assert.equal(f.calls[0][3],'user_id');
  f.row.status='in_progress';f.row.checkinAt=new Date();
  await service.queueCurrent(id,user);
  assert.equal(f.calls.length,1);
  const saved=f.db.data.dly_sys_param[0];
  saved.paramValue=JSON.stringify({...JSON.parse(saved.paramValue),state:'failed',attempts:1,nextAttemptAt:'2000-01-01'});
  await service.deliver(id);
  assert.equal(f.calls.length,2);assert.equal(f.calls[1][0],'lark-self');
  assert.equal(JSON.parse(saved.paramValue).state,'sent');
});
for(const [kind,Service] of [['construction',ConstructionReviewNotificationsService],['debugging',DebuggingReviewNotificationsService]]) {
  test(`${kind}审核送审核群、退回送兼任本人，重复flush不重发`,async()=>{
    const f=fixture();
    const service=new Service(f.db,f.bot,f.auth,{resolve:async()=>DEFAULT_REVIEW_CHATS});
    await service.enqueue(f.db,f.row,'submit');
    await service.flush();
    assert.equal(f.calls[0][0],DEFAULT_REVIEW_CHATS[kind]);assert.equal(f.calls[0][3],'chat_id');
    // A different revision represents a later rejection of this submission.
    f.row.deliveryRevision++;
    await service.enqueue(f.db,f.row,'reject','隔离整改原因');
    await service.flush();
    assert.equal(f.calls[1][0],'lark-self');assert.equal(f.calls[1][3],'user_id');
    assert.match(f.calls[1][1].elements[0].text.content,/隔离整改原因/);
    assert(f.calls[1][1].elements[1].actions[0].url.includes(id));
    await service.flush();
    assert.equal(f.calls.length,2);
  });
}
