require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { SubsystemCatalogService } = require('../dist/server/modules/service-center/subsystem-catalog.service.js');
const { SubsystemController } = require('../dist/server/modules/delivery/legacy/modules/subsystem/subsystem.controller.js');

test('全局目录按项目归属，不提供直接合同关系，授权缺失不阻止展示', async () => {
  const calls=[];
  const base={search:async (...args)=>{calls.push(args);return {items:[{record_id:'recS',fields:{'业务系统名称':'历史系统','所属项目':[{id:'recP'}],'软件类型':'ACMS','来源parkcode':'OLD'}}],total:20413,has_more:true,page_token:'next'};},batchGet:async()=>[{record_id:'recP',fields:{'项目名称':'历史项目'}}]};
  const result=await new SubsystemCatalogService(base).list({cursor:'current',pageSize:20,search:'ACMS'});
  assert.equal(calls[0][0],'subsystems');assert.equal(calls[0][3],'current');assert.equal(calls[0][4],20);
  assert.deepEqual(calls[0][2].conditions,[{field_name:'演示数据',operator:'is',value:['false']}]);
  assert.equal(result.total,20413);assert.equal(result.nextCursor,'next');assert.equal(result.hasMore,true);
  assert.equal(Object.hasOwn(result.items[0].values,'关联合同'),false);assert.equal(result.items[0].values['授权有效期'],'');
  assert.equal(result.items[0].values['业务系统parkcode'],'');assert.equal(result.items[0].values['来源parkcode'],'OLD');
  assert.deepEqual(result.items[0].labels['所属项目'],['历史项目']);
});

test('项目页和全局目录使用同一套查询，项目过滤不依赖反向字段',async()=>{
  let filter;
  const base={search:async(_k,_f,where)=>{filter=where;return {items:[],has_more:false,total:0};},batchGet:async()=>[]};
  await new SubsystemCatalogService(base).list({projectId:'recP',status:'待核实'});
  assert.ok(filter.conditions.some(c=>c.field_name==='所属项目'&&c.value[0]==='recP'));
  assert.ok(filter.conditions.some(c=>c.field_name==='实例核实状态'&&c.value[0]==='待核实'));
  await assert.rejects(new SubsystemCatalogService(base).list({projectId:'bad'}),/标识无效/);
  await assert.rejects(new SubsystemCatalogService(base).list({status:'其他'}),/状态无效/);
});

test('管理读取仍用Base，创建委托窄服务，通用PUT继续拒绝',async()=>{
  const queries=[],creates=[];const controller=new SubsystemController(
    {list:async q=>{queries.push(q);return {items:[],hasMore:false,warnings:[]};}},
    {options:async q=>({readOnly:false,search:q.search}),create:async(body,user)=>{creates.push({body,user});return {number:'SYS-202612-000001'};}});
  await controller.list({demo:true,pageSize:20});assert.equal(queries[0].demo,false);
  assert.deepEqual(await controller.create({userContext:{userId:'actor'}},{projectId:'recP'}),{number:'SYS-202612-000001'});
  assert.deepEqual(creates,[{body:{projectId:'recP'},user:'actor'}]);
  assert.throws(()=>controller.update(),/只读/);
  assert.deepEqual(await controller.options({search:'项目'}),{readOnly:false,search:'项目'});
});

test('编号搜索只对文本字段模糊匹配，软件系统单选用明确选项查询',async()=>{
 let filter;const base={search:async(_k,_f,q)=>{filter=q;return {items:[],has_more:false,total:0};},batchGet:async()=>[]};
 const service=new SubsystemCatalogService(base);await service.list({search:'SYS-202612-000001'});
 assert.ok(!filter.children[0].conditions.some(c=>c.field_name==='软件系统'));
 assert.ok(filter.children[0].conditions.some(c=>c.field_name==='子系统编号'&&c.operator==='contains'));
 await service.list({search:'停车'});
 assert.deepEqual(filter.children[0].conditions.filter(c=>c.field_name==='软件系统'),[
 {field_name:'软件系统',operator:'is',value:['停车收费系统']},
 {field_name:'软件系统',operator:'is',value:['路边停车系统']}]);
});
