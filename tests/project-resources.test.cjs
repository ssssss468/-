require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contractNumbers, contractUrls, responsibilityMatches } = require('../dist/server/modules/service-center/project-resource-values.js');
const { ProjectResourcesService } = require('../dist/server/modules/service-center/project-resources.service.js');
const { SubsystemCatalogService } = require('../dist/server/modules/service-center/subsystem-catalog.service.js');
const row = (id, fields) => ({record_id:id,fields});
const link = (...ids) => ({link_record_ids:ids});
test('合同号保持完整字符，去重排序，固定合同系统域名，不采用底表任意链接', () => {
  const numbers=contractNumbers([row('rec1',{'合同号':' A&B/一,二 '}),row('rec2',{'合同号':'A&B/一,二'}),row('rec3',{'合同号':'  '})]);
  assert.deepEqual(numbers,['A&B/一,二']);
  const url=new URL(contractUrls(numbers)[0]);
  assert.equal(url.origin,'https://m9odojouw5.feishuapp.com');
  assert.equal(url.pathname,'/app/app_17fsgyg2pwy/contract-detail');
  assert.deepEqual(url.searchParams.getAll('contractNo'),numbers);
});
test('超过100份合同完整分批，不截断或丢失合同号', () => {
  const numbers=Array.from({length:201},(_,i)=>'合同'+i);
  const urls=contractUrls(numbers);
  assert.deepEqual(urls.map(url=>new URL(url).searchParams.getAll('contractNo').length),[100,100,1]);
  assert.deepEqual(urls.flatMap(url=>new URL(url).searchParams.getAll('contractNo')),numbers);
  assert.deepEqual(contractUrls([]),[]);
});
test('明确项目来源优先，合同相同也不能把其他项目的责任拉入', () => {
  const r=row('recR',{'历史来源项目':link('recOther'),'合同号':'C-1'});
  assert.equal(responsibilityMatches(r,'recProject',new Set(),new Set(['C-1'])),false);
  assert.equal(responsibilityMatches(r,'recOther',new Set(),new Set()),true);
});
test('有明确项目合同关系时仅按关系匹配，无关系时合同号精确匹配', () => {
  assert.equal(responsibilityMatches(row('recR',{'历史项目合同关联':link('recContract'),'合同号':'C-1'}),'recP',new Set(['recDifferent']),new Set(['C-1'])),false);
  assert.equal(responsibilityMatches(row('recR',{'历史项目合同关联':link('recContract')}),'recP',new Set(['recContract']),new Set()),true);
  assert.equal(responsibilityMatches(row('recR',{'合同号':'C-10'}),'recP',new Set(),new Set(['C-1'])),false);
  assert.equal(responsibilityMatches(row('recR',{'合同号':'C-1、C-2'}),'recP',new Set(),new Set(['C-2'])),true);
});
test('读取子系统排除错误反向关系，不能仅凭项目名称归集', async () => {
  const base={get:async()=>row('recP',{}),search:async()=>({items:[
    row('recA',{'业务系统名称':'同名系统','所属项目':link('recP')}),row('recB',{'业务系统名称':'同名系统','所属项目':link('recOther')})],has_more:false}),batchGet:async()=>[]};
  const service=new ProjectResourcesService(base,new SubsystemCatalogService(base));
  const result=await service.read('recP','subsystems',{});
  assert.deepEqual(result.items.map(r=>r.id),['recA']);
});
test('历史责任无需合同也能读到，保持待核实，不调用整库搜索，不泄漏来源字段', async () => {
  const source=row('recR',{'历史来源项目':link('recP'),'服务责任名称':'历史维保','责任状态':{type:1,value:[{text:'状态待核实'}]},'资料核实状态':'待核实','历史来源键':'private'});
  const service=new ProjectResourcesService({get:async()=>row('recP',{'历史服务责任':link('recR')}),batchGet:async(key,ids)=>key==='responsibilities'?ids.map(()=>source):[],search:async()=>{throw new Error('不得整库扫描');}});
  const result=await service.read('recP','responsibilities',{});
  assert.equal(result.items[0].values['责任状态'],'状态待核实');
  assert.equal(result.items[0].values['历史来源键'],undefined);
  assert.equal(result.warnings.length,1);
});
