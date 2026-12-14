require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=require('path').resolve(__dirname,'../dist/shared',name.slice(8));return resolve.call(this,name,parent,...rest);};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const {BadRequestException,ForbiddenException}=require('@nestjs/common');
const {ProjectAssociationService}=require('../dist/server/modules/delivery/project-association.service.js');
const id='11111111-1111-4111-8111-111111111111',GROUP='oc_e105600e958196ceaf83953a722c65c2',CONFIG='delivery-project-associator';
// 线上现网私聊配置（默认值同款），群配置为项目关联群；均为配置夹具，不发送任何真实消息。
const privateConfig={userId:'1879439246345450',name:'苏柳方',email:'suliufang@akeparking.cn'},groupConfig={target:'group',chatId:GROUP,name:'艾服务｜项目关联群'};
// In-memory fixture: conditions are compiled from the actual Drizzle predicates (equality only).
function database(seed={}){
 const data={dly_ticket:[],dly_sys_param:[],dly_ticket_log:[],...seed};let sequence=0;
 const dialect=new PgDialect();
 const matches=(row,predicate)=>{
  if(!predicate)return true;const q=dialect.sqlToQuery(predicate);
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase());if(row[prop]!==q.params[+m[2]-1])return false;}
  return true;
 };
 const db={data};
 db.select=projection=>({from:table=>{let predicate;const b={where:p=>(predicate=p,b),for:()=>b,then:(ok,no)=>Promise.resolve(data[getTableName(table)].filter(r=>matches(r,predicate)).map(r=>projection?Object.fromEntries(Object.entries(projection).map(([k,c])=>[k,r[c.name.replace(/_([a-z])/g,(_,x)=>x.toUpperCase())]])):structuredClone(r))).then(ok,no)};return b;}});
 db.insert=table=>({values:values=>{let upsert;const run=()=>{const name=getTableName(table);for(const r of (Array.isArray(values)?values:[values])){const i=r.paramKey?data[name].findIndex(x=>x.paramKey===r.paramKey):-1;if(i<0)data[name].push({...structuredClone(r),id:r.id||'fixture-'+(++sequence)});else if(upsert)Object.assign(data[name][i],structuredClone(upsert));}return [];};
  const api={onConflictDoNothing:async()=>run(),onConflictDoUpdate:o=>(upsert=o.set,api),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};return api;}});
 db.update=table=>({set:patch=>({where:predicate=>{const run=()=>{const rows=data[getTableName(table)].filter(r=>matches(r,predicate));for(const row of rows)Object.assign(row,structuredClone(patch));return rows.map(r=>({id:r.id}));};return{returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}})});
 return db;
}
function fixture(config){
 const row={id,ticketNo:'SC-UNIT',title:'项目关联单元夹具（非业务）',ticketType:'delivery',status:'pending_project',deliveryRevision:0,createdBy:'operator',updatedAt:new Date()};
 const db=database({dly_ticket:[row],...(config?{dly_sys_param:[{id:1,paramKey:CONFIG,paramValue:JSON.stringify(config),createdBy:'admin-0'}]}:{})});
 const calls=[],members=new Set(),lark={};
 const bot={associationCard:async(...args)=>{calls.push(args);return{message_id:'om_fixture'};},groupMember:async(c,u)=>members.has(u)};
 const auth={getBatchLarkUserIds:async([u])=>[lark[u]||null]};
 return {db,calls,bot,members,lark,service:new ProjectAssociationService(db,{},bot,auth,{},{},{})};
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
