const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '../..');
const ts = require(root + '/node_modules/typescript');
const tables = {};
for (const name of ['staff','sysParam','ticket','ticketLog','ticketExecRecord']) {
  tables[name] = new Proxy({table:name}, {get:(target,key)=>key in target ? target[key] : {table:name,key}});
}
const decorate = () => () => {};
class BusinessError extends Error {}
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file,m);
  m.paths=Module._nodeModulePaths(root);
  const native=m.require.bind(m);
  m.require=id=>{
    if(id==='@nestjs/common')return {Injectable:decorate,Inject:decorate,Optional:decorate,BadRequestException:BusinessError,ForbiddenException:BusinessError,ConflictException:BusinessError};
    if(id==='@lark-apaas/fullstack-nestjs-core')return {};
    if(id==='drizzle-orm')return {eq:(col,value)=>({kind:'eq',col,value}),and:(...parts)=>({kind:'and',parts}),inArray:(col,values)=>({kind:'in',col,values}),desc:()=>null,sql:(strings,...values)=>({kind:'sql',strings,values})};
    if(id.endsWith('/database/schema'))return tables;
    if(id.startsWith('@shared/'))return load(root+'/shared/'+id.slice(8)+'.ts');
    if(id.startsWith('.')){
      const next=path.resolve(path.dirname(file),id)+'.ts';
      if(next.includes(path.sep+'shared'+path.sep)||['./mobile-work.info','./debugging-inspection-context','./provider-assignment-group','../../../debug-task-notification.service'].includes(id))return load(next);
      return {};
    }
    return native(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,file);
  return m.exports;
}
const {DebugTaskNotificationService}=load(root+'/server/modules/delivery/debug-task-notification.service.ts');
const {DebuggingExecutionService}=load(root+'/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts');
const delivery=load(root+'/shared/delivery-source/delivery-fields.ts');
const request1='11111111-1111-4111-8111-111111111111',request2='22222222-2222-4222-8222-222222222222';
function fixture(){
  const data={
    ticket:[{id:'order',ticketType:'delivery',ticketNo:'SC-TEST',title:'隔离项目',projectId:'project',dispatchMode:'onsite',currentNode:'debugging',status:'pending_debugging',deliveryRevision:0,deliveryFields:delivery.deliveryFieldValuesSchema.parse({debugStaffId:'33333333-3333-4333-8333-333333333333'}),createdAt:new Date(),updatedAt:new Date()}],
    staff:[{id:'33333333-3333-4333-8333-333333333333',name:'主调试人',status:'active',platformUserId:'main-user'},{id:'44444444-4444-4444-8444-444444444444',name:'协助人',status:'active',platformUserId:'helper-user'},{id:'55555555-5555-4555-8555-555555555555',name:'未绑定人',status:'active',platformUserId:null}],
    sysParam:[{id:'cfg',paramKey:'delivery-provider-group',paramValue:JSON.stringify({target:'group',chatId:'oc_group'})}],
    ticketLog:[],ticketExecRecord:[],
  };
  const matches=(row,cond)=>{
    if(!cond)return true;
    if(cond.kind==='eq')return row[cond.col.key]===cond.value;
    if(cond.kind==='in')return cond.values.includes(row[cond.col.key]);
    if(cond.kind==='and')return cond.parts.every(part=>matches(row,part));
    if(cond.kind==='sql'){
      if(cond.strings.join('').includes('LIKE'))return row.paramKey.startsWith(cond.values.find(v=>typeof v==='string').replace(/%$/,''));
      if(cond.strings.join('').includes('COALESCE'))return (row.deliveryRevision??0)===cond.values.at(-1);
    }
    return true;
  };
  const db={
    select:selection=>({from:table=>{
      let condition=null,limit=Infinity;
      const result=()=>data[table.table].filter(r=>matches(r,condition)).slice(0,limit).map(row=>selection?Object.fromEntries(Object.entries(selection).map(([name,col])=>[name,row[col.key]])):structuredClone(row));
      const query={where:c=>{condition=c;return query;},limit:n=>{limit=n;return query;},orderBy:()=>query,then:(ok,bad)=>Promise.resolve(result()).then(ok,bad)};
      return query;
    }}),
    update:table=>({set:patch=>({where:condition=>{
      const result=()=>{const rows=data[table.table].filter(r=>matches(r,condition));rows.forEach(r=>Object.assign(r,structuredClone(patch)));return rows.map(r=>({id:r.id}));};
      return {returning:async()=>result(),then:(ok,bad)=>Promise.resolve(result()).then(ok,bad)};
    }})}),
    insert:table=>({values:value=>{
      const write=(upsert=false)=>{
        const existing=table.table==='sysParam'&&data.sysParam.find(r=>r.paramKey===value.paramKey);
        if(existing){if(upsert)Object.assign(existing,value);return;}
        data[table.table].push({id:String(data[table.table].length+1),...structuredClone(value)});
      };
      return {onConflictDoNothing:async()=>write(),onConflictDoUpdate:async()=>write(true),then:(ok,bad)=>{write();return Promise.resolve().then(ok,bad);}};
    }}),
    transaction:async callback=>{
      const snapshot=structuredClone(data);
      try{return await callback(db);}catch(error){for(const key of Object.keys(data))data[key]=snapshot[key];throw error;}
    },
  };
  const cards=[];
  const bot={associationCard:async(receiver,card,uuid,type)=>{
    assert.ok(uuid.length<=50,'飞书消息uuid长度不得超过50，实际为'+uuid.length);
    if(bot.fail)throw new Error('模拟通知失败');
    cards.push({receiver,card,uuid,type});
    return {message_id:'msg-'+cards.length};
  }};
  const notifications=new DebugTaskNotificationService(db,bot,{getBatchLarkUserIds:async users=>users.map(u=>'feishu-'+u)});
  const support={getTicketOrThrow:async()=>structuredClone(data.ticket[0]),loadStaffNames:async()=>new Map(data.staff.map(p=>[p.id,p.name]))};
  const fields={get:async()=>({ticketId:'order',projectName:'隔离项目',projectAddress:'测试地址',needConstruction:true,debugMode:'onsite',source:delivery.contractDeliverySourceSchema.parse({}),values:data.ticket[0].deliveryFields,subsystems:[],surveyAttachments:[],materialRows:[]})};
  const service=new DebuggingExecutionService(db,support,fields,undefined,undefined,undefined,notifications);
  service.actor=async()=>null;
  const trigger=id=>service.triggerAssistDispatch('order',{revision:data.ticket[0].deliveryRevision,requestId:id},'operator',true);
  const assign=(id,staffId='44444444-4444-4444-8444-444444444444')=>service.assist('order',{revision:data.ticket[0].deliveryRevision,staffId,requestId:id},'operator',true);
  return {data,cards,bot,service,notifications,trigger,assign};
}
(async()=>{
  let checks=0;
  const check=(actual,expected)=>{assert.deepEqual(actual,expected);checks++;};
  const f=fixture();
  check((await f.trigger(request1)).state,'sent');
  check(f.cards.length,1);
  check(f.cards[0].type,'chat_id');
  check(f.cards[0].receiver,'oc_group');
  check(f.data.ticket[0].deliveryFields.assistDebugStaffId,'');
  check(f.cards[0].card.elements[1].actions[0].url.endsWith('/debugging-assist/order/'+request1),true);
  await f.trigger(request1);
  check(f.cards.length,1);
  await f.assign(request1);
  check(f.data.ticket[0].deliveryFields.assistDebugStaffId,'44444444-4444-4444-8444-444444444444');
  check(f.data.ticket[0].deliveryFields.debugStaffId,'33333333-3333-4333-8333-333333333333');
  check(f.cards.length,2);
  check(f.cards[1].type,'user_id');
  check(f.cards[1].receiver,'feishu-helper-user');
  check(f.cards[1].card.elements[1].actions[0].url.endsWith('/m/work/order?category=debugging&task=debugging'),true);
  await assert.rejects(f.assign(request1),/已办理或失效/);checks++;
  await f.trigger(request2);
  check((await f.service.assistDispatchInfo('order',request1,'operator',true)).state,'expired');
  await assert.rejects(f.assign(request1),/已办理或失效/);checks++;
  await f.assign(request2);
  check(f.cards.length,4);
  check(f.cards[1].uuid!==f.cards[3].uuid,true);
  check((await f.service.assistDispatchInfo('order',request2,'operator',true)).state,'completed');
  const unbound=fixture();
  await unbound.trigger(request1);await unbound.assign(request1,'55555555-5555-4555-8555-555555555555');
  check(unbound.cards.length,1);
  check(JSON.parse(unbound.data.sysParam.find(r=>r.paramKey.includes(':assist:')).paramValue).state,'failed');
  const fail=fixture();fail.bot.fail=true;
  check((await fail.trigger(request1)).state,'failed');
  check(fail.data.ticket[0].deliveryFields.assistDebugStaffId,'');
  const stale=fixture();await stale.trigger(request1);
  await assert.rejects(stale.service.assist('order',{revision:0,staffId:'44444444-4444-4444-8444-444444444444',requestId:request1},'operator',true),/已更新/);checks++;
  check(stale.data.ticket[0].deliveryFields.assistDebugStaffId,'');
  stale.data.staff[1].status='inactive';
  await assert.rejects(stale.assign(request1),/启用中的实际执行人员/);checks++;
  stale.data.ticket[0].status='completed';
  await assert.rejects(stale.trigger(request2),/工单已完成，不能指派协助调试服务商/);checks++;
  const groupFallback=fixture();
  groupFallback.data.staff[0].platformUserId=null;
  await groupFallback.notifications.queueCurrent('order','operator');
  check(groupFallback.cards[0].type,'chat_id');
  check(JSON.parse(groupFallback.data.sysParam.find(row=>row.paramKey.endsWith(':33333333-3333-4333-8333-333333333333')).paramValue).target,'group');
  check(groupFallback.data.ticketLog.at(-1).content.includes('未发送个人通知'),true);
  check(groupFallback.cards[0].card.elements[0].text.content.includes('当前选定的调试服务人员档案'),true);
  const personalNotice=fixture();
  await personalNotice.notifications.queueCurrent('order','operator');
  check(personalNotice.cards[0].type,'user_id');
  check(JSON.parse(personalNotice.data.sysParam.find(row=>row.paramKey.endsWith(':33333333-3333-4333-8333-333333333333')).paramValue).target,'personal');
  check(personalNotice.data.ticketLog.at(-1).content.includes('已向调试服务商个人'),true);
  console.log(JSON.stringify({checks,result:'PASS',scope:'真实服务与通知outbox，隔离数据库及机器人边界'}));
})().catch(error=>{console.error(error);process.exitCode=1;});
