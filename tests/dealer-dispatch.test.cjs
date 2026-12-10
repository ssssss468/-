const assert = require('node:assert/strict');
const test = require('node:test');
const {resolveDispatch, loadProjectDispatch, planProjectDispatch} = require('../dist/server/modules/service-center/project-dispatch.plan.js');
const row = (record_id,fields) => ({record_id,fields});
const grid = row('recGrid', {'状态':'有效','网格负责人':['recHQ']});
const dealer = row('recDealer', {'服务商名称':'经销商甲','默认接单负责人':['recDefault']});
const people = [row('recHQ', {'状态':'在岗'}),row('recDefault', {'状态':'在岗','所属服务商':['recDealer']}),row('recSpecial', {'状态':'在岗','所属服务商':['recDealer']}),row('recOther', {'状态':'在岗','所属服务商':['recOtherDealer']})];
const grids = new Map([[grid.record_id,grid]]), staff = new Map(people.map(p=>[p.record_id,p])), providers = new Map([[dealer.record_id,dealer]]);
const project = extra => row('recProject', {'接单责任归属':'服务商负责','所属服务网格':['recGrid'],'售后负责经销商':['recDealer'],...extra});
test('经销商项目使用本单位默认人员，绝不取属地网格员',()=>{
 assert.deepEqual(resolveDispatch(project(),grids,staff,providers),{personIds:['recDefault'],defaultPersonIds:['recDefault'],source:'跟随经销商'});
});
test('经销商项目指定人员优先，保留默认人员供清除指定后恢复',()=>{
 assert.deepEqual(resolveDispatch(project({'项目指定接单负责人':['recSpecial']}),grids,staff,providers),{personIds:['recSpecial'],defaultPersonIds:['recDefault'],source:'项目指定'});
});
test('指定总部人员或其他经销商人员时待配置，不回退默认人员',()=>{
 for(const id of ['recHQ','recOther','recMissing']){
  const result=resolveDispatch(project({'项目指定接单负责人':[id]}),grids,staff,providers);
  assert.deepEqual(result.personIds,[]);assert.equal(result.source,'待配置');assert.ok(result.reason);
 }
});
test('缺少经销商、多人负责、暂停合作或默认人员离岗，均不回退总部',()=>{
 for(const p of [project({'售后负责经销商':[]}),project({'售后负责经销商':['recDealer','recOtherDealer']})]) assert.deepEqual(resolveDispatch(p,grids,staff,providers).personIds,[]);
 assert.deepEqual(resolveDispatch(project(),grids,staff,new Map([['recDealer',row('recDealer',{'准入状态':'暂停合作'})]])).personIds,[]);
 const changed=new Map(staff);changed.set('recDefault',row('recDefault',{'状态':'休假','所属服务商':['recDealer']}));
 assert.deepEqual(resolveDispatch(project(),grids,changed,providers).personIds,[]);
});
test('未配置经销商默认人员时，可使用本单位明确指定的人员',()=>{
 const empty=new Map([['recDealer',row('recDealer',{})]]);
 const result=resolveDispatch(project({'项目指定接单负责人':['recSpecial']}),grids,staff,empty);
 assert.deepEqual(result.personIds,['recSpecial']);assert.deepEqual(result.defaultPersonIds,[]);
});
test('责任待核实不能因为已有网格、旧默认人或指定人就派单',()=>{
 const result=resolveDispatch(project({'接单责任归属':'待核实','项目指定接单负责人':['recSpecial'],'默认接单负责人':['recHQ']}),grids,staff,providers);
 assert.equal(result.source,'待配置');assert.deepEqual(result.personIds,[]);
});
test('经销商默认人员变更可由同步更新，不改责任单位与项目指定值',()=>{
 const updated=row('recDealer',{'默认接单负责人':['recSpecial']});
 const changes=planProjectDispatch([project({'默认接单负责人':['recDefault'],'接单负责人来源':'跟随经销商'})],[grid],people,[updated]);
 assert.deepEqual(changes[0].fields,{'默认接单负责人':['recSpecial'],'接单负责人来源':'跟随经销商'});
});
test('演示项目不会使用正式经销商或正式人员',()=>{
 assert.deepEqual(resolveDispatch(project({'演示数据':true}),grids,staff,providers).personIds,[]);
});
test('读取项目接单信息时加载经销商及其默认人员',async()=>{
 const data={grids:[grid],providers:[dealer],staff:people};
 const base={batchGet:async(k,ids)=>data[k].filter(r=>ids.includes(r.record_id))};
 const result=await loadProjectDispatch(base,[project()]);
 assert.equal(result.results.get('recProject').source,'跟随经销商');
 assert.deepEqual(result.results.get('recProject').personIds,['recDefault']);
});
