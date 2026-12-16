const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),file=path.join(root,'scripts/check-construction-checklist-service.cjs');
const source=fs.readFileSync(file,'utf8').split('(async () => {')[0]
  .replace('row, writes, records, logs, service,','row, writes, records, logs, service, budgetResult,');
const mod=new Module(file,module);mod.paths=Module._nodeModulePaths(root);
mod._compile(source+'\nmodule.exports={harness,completeDraft,construction};',file);
const {harness,completeDraft,construction}=mod.exports;
const checks=[];
const item=(key,name,photo)=>({key,row:9,name,quantity:2,photo});
const photo=key=>({name:'隔离附件.png',url:'https://example.test/photo.png',filePath:'construction/construction-test/'+key+'.png'});
function createFixture({dynamic=false,legacy=false,ready=true}={}){
  const fixture=harness(ready);
  fixture.budgetResult.items=dynamic?[
    item('budget:a','设备甲','控制器内部照'),item('budget:b','安全岛','安装后照片'),
    item('budget:c','发货材料','公司发货无需拍照'),item('budget:d','无附加要求',''),
  ]:[];
  const draft=completeDraft(fixture.row.id,1);
  draft.hiddenRecords=legacy?[{part:'',item:'历史未填',spec:'',quantity:'-1'}]:[];
  draft.progressPct=legacy?'30':'';
  draft.progressNote=legacy?'历史进度资料':'';
  if(dynamic){draft.files['budget:a']=[photo('a')];draft.files['budget:b']=[photo('b')];}
  return {fixture,draft};
}
(async()=>{
  for(const dynamic of [false,true]){
    const {fixture,draft}=createFixture({dynamic});
    const doc=await fixture.service.get(fixture.row.id);
    assert.deepEqual(doc.requirements.filter(rule=>rule.stage==='process').map(rule=>rule.key),dynamic?['budget:a','budget:b']:[]);
    const result=await fixture.send('submit',draft);
    assert.equal(result.state.draft.hiddenRecords.length,0);
    assert.equal(fixture.row.status,'pending_internal_acceptance');
    assert.equal(result.state.review.result,'pending');
    checks.push({dynamic,emptyLegacyRecordsSubmit:true,processFromChecklistOnly:true});
  }
  const {fixture,draft}=createFixture({dynamic:true});
  delete draft.files['budget:b'];
  await assert.rejects(fixture.send('submit',draft),/安全岛/);
  assert.equal(fixture.writes.length,0);
  assert.equal(fixture.row.status,'in_progress');
  checks.push({missingChecklistPhotoRejected:true,noWriteOnRejection:true});
  const blocked=createFixture({ready:false});
  await assert.rejects(blocked.fixture.send('submit',blocked.draft),/施工清单校验/);
  await blocked.fixture.send('save',blocked.draft);
  assert.equal(blocked.fixture.row.status,'in_progress');
  checks.push({badChecklistStillBlocksSubmit:true,saveStillAvailable:true});
  const old=createFixture({legacy:true});
  await old.fixture.send('save',old.draft);
  const reread=await old.fixture.service.get(old.fixture.row.id);
  assert.deepEqual(reread.state.draft.hiddenRecords,old.draft.hiddenRecords);
  assert.equal(reread.state.draft.progressNote,'历史进度资料');
  await old.fixture.send('submit',old.draft);
  assert.equal(old.fixture.row.status,'pending_internal_acceptance');
  checks.push({legacyDataPreserved:true,removedLegacyCompletenessGate:true});
  fs.writeFileSync(path.join(__dirname,'service-results.json'),JSON.stringify({at:new Date().toISOString(),boundary:'真实施工执行服务，隔离数据库和预算边界',checks},null,2));
  console.log(JSON.stringify(checks));
})().catch(error=>{console.error(error);process.exitCode=1;});
