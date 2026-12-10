require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const {ServiceCenterService}=require('../dist/server/modules/service-center/service-center.service.js');
test('服务商人员按所属单位和在岗状态查询，保留服务端分页',async()=>{
 const calls=[];const s=new ServiceCenterService({search:async(...args)=>{calls.push(args);return {items:[],has_more:true,page_token:'next'};},batchGet:async()=>[]});
 const result=await s.list('staff',{providerId:'recDealer',status:'在岗',cursor:'cursor',pageSize:20});
 assert.ok(calls[0][2].conditions.some(c=>c.field_name==='所属服务商'&&c.value[0]==='recDealer'));
 assert.ok(calls[0][2].conditions.some(c=>c.field_name==='状态'&&c.value[0]==='在岗'));
 assert.equal(calls[0][3],'cursor');assert.equal(result.nextCursor,'next');
});
test('服务商项目含售后负责及一般协作，地域和关键词筛选同时生效',async()=>{
 let filter;const s=new ServiceCenterService({search:async(_key,_fields,f)=>{filter=f;return {items:[],has_more:false};},batchGet:async()=>[]});
 await s.list('projects',{providerId:'recDealer',gridIds:'recGrid',search:'医院'});
 assert.deepEqual(filter.children[0].conditions.map(c=>c.field_name),['售后负责经销商','关联服务商']);
 assert.equal(filter.children[0].conjunction,'or');
 assert.equal(filter.children[1].conditions[0].field_name,'所属服务网格');
 assert.deepEqual(filter.children[2].conditions.map(c=>c.field_name),['项目名称','详细地址']);
});
test('拒绝错误主体和非法服务商ID，避免无效范围读取',async()=>{
 const s=new ServiceCenterService({search:async()=>{throw Error('不得读取');}});
 await assert.rejects(s.list('contacts',{providerId:'recDealer'}),/仅用于/);
 await assert.rejects(s.list('staff',{providerId:'invalid'}),/标识无效/);
});
test('默认接单人拒绝其他单位和非在岗人员',async()=>{
 const provider={record_id:'recDealer',fields:{'服务商名称':'测试服务商','演示数据':true}};
 for(const fields of [{'状态':['在岗'],'所属服务商':['recOther']},{'状态':['停用'],'所属服务商':['recDealer']}]){
  const s=new ServiceCenterService({get:async key=>key==='providers'?provider:{record_id:'recPerson',fields:{...fields,'演示数据':true}}});
  await assert.rejects(s.save('providers',{values:{'默认接单负责人':['recPerson']},requestId:'5c6a5f47-8f52-4d94-9c30-4d1a25d79b7c'},'recDealer',true),/在岗且属于本服务商/);
 }
});
test('静态联系人及本单位默认接单人可保存，未提交的电话等资料不重写',async()=>{
 const provider={record_id:'recDealer',fields:{'服务商名称':'演示服务商','演示数据':true,'对接电话':'13800000000'}};
 const person={record_id:'recPerson',fields:{'姓名':'演示人员','状态':['在岗'],'所属服务商':['recDealer'],'演示数据':true}};
 let written;
 const s=new ServiceCenterService({
  get:async key=>key==='providers'?provider:person,
  batchGet:async()=>[person],
  write:async(key,fields,id)=>{written={key,fields,id};Object.assign(provider.fields,fields);return provider;},
 });
 await s.save('providers',{values:{'联系人':'演示对接人','默认接单负责人':['recPerson']},requestId:'5c6a5f47-8f52-4d94-9c30-4d1a25d79b7c'},'recDealer',true);
 assert.equal(written.key,'providers');assert.equal(written.id,'recDealer');
 assert.equal(written.fields['联系人'],'演示对接人');
 assert.deepEqual(written.fields['默认接单负责人'],['recPerson']);
 assert.equal(written.fields['对接电话'],undefined);assert.equal(provider.fields['对接电话'],'13800000000');
});
