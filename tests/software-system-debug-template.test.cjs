require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const {softwareSystemPhotoCategories} = require('../dist/shared/delivery-source/software-system.js');
const {subsystemPhotoRules} = require('../dist/shared/delivery-source/subsystem-association.js');
const {debuggingNodeComplete,debuggingPhotoErrors} = require('../dist/shared/delivery-source/task-submit-validation.js');
const {DeliverySubsystemReader} = require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.js');
const {fixture,now,debugFile,completed} = require('../scripts/check-debugging-inspection-service.cjs');

const systems = [
  ['停车收费系统','ACMS','0','deviceSide'],
  ['车位引导系统','MPGS','1','guideScreen'],
  ['路边停车系统','RPMS','2','magneticDetector'],
  ['人行门禁系统','云门禁','3','faceMachine'],
];
const base = (system='停车收费系统',software='ACMS',legacy=['0']) => ({
  id:'base:recTemplate',source:'base',name:'历史名称',number:'SYS-202612-000001',
  softwareSystem:system,systemSoftware:software,productType:system,photoCategories:softwareSystemPhotoCategories(system,software).photoCategories,
  legacyPhotoCategories:legacy,solutionTags:['出入口'],missingFields:[],
});
const draftFor = subsystem => ({
  values:{['subsystem:'+subsystem.id]:'核对完成'},
  files:{debugInspection:[debugFile],...Object.fromEntries(subsystemPhotoRules(subsystem).rules.filter(rule=>rule.required).map(rule=>[
    'sub:'+subsystem.id+':'+rule.key,Array.from({length:rule.min},(_,index)=>({...debugFile,filePath:'debugging/order-1/'+rule.key+'-'+index+'.jpg'})),
  ]))},
});
const setup = (subsystem,state) => {
  const f=fixture({needConstruction:false,subsystems:[subsystem],state});
  f.fieldDoc.values.subsystemIds=[subsystem.id];
  return f;
};
const active = () => ({at:now,longitude:113,latitude:23,address:'test',staffId:'11111111-1111-4111-8111-111111111111',userId:'worker',outAt:null,outFile:null});

for(const [system,software,category,key] of systems){
  test('正式子系统 '+system+' 使用对应设备资料且不依赖方案',async()=>{
    const row={record_id:'recTemplate',fields:{'子系统编号':'SYS-202612-000001','软件系统':system,'软件类型':software,'所属项目':['recP'],'解决方案标签':[]}};
    const reader=new DeliverySubsystemReader({}, {batchGet:async()=>[row]}, {list:async()=>({items:[{id:row.record_id,values:row.fields}],hasMore:false})});
    const project={id:'project-1',source:'target_base:recP',projectNo:'BASE-recP',address:''};
    const [subsystem]=await reader.validate(['base:recTemplate'],project,[]);
    assert.equal(subsystem.number,'SYS-202612-000001');
    assert.equal(subsystem.softwareSystem,system);
    assert.deepEqual(subsystem.photoCategories,[category]);
    assert.deepEqual(subsystem.missingFields,[]);
    const rules=subsystemPhotoRules(subsystem);
    assert.ok(rules.rules.some(rule=>rule.key===key));
    row.fields['解决方案标签']=['其他','充电'];
    const [changed]=await reader.validate(['base:recTemplate'],project,[]);
    assert.deepEqual(subsystemPhotoRules(changed),rules);
    const draft=draftFor(changed);
    assert.deepEqual(debuggingPhotoErrors(draft,[changed]),[]);
    const required=rules.rules.find(rule=>rule.required);
    draft.files['sub:'+changed.id+':'+required.key]=[];
    assert.ok(debuggingPhotoErrors(draft,[changed]).length);
  });
}
test('明确历史别名可过渡，空值未知及显式软件系统冲突不默认套模板',()=>{
  for(const [type,expected] of [['门禁系统','3'],['MQTT','0'],['SDK对接','0'],['TCP对接','0'],['城市诱导系统','2']])
    assert.deepEqual(softwareSystemPhotoCategories('',type).photoCategories,[expected]);
  for(const type of ['','其他','慧泽云'])assert.ok(softwareSystemPhotoCategories('',type).missingFields.length);
  assert.ok(softwareSystemPhotoCategories('未知系统','ACMS').missingFields.length);
  assert.deepEqual(softwareSystemPhotoCategories('未知系统','ACMS').photoCategories,[]);
  assert.ok(softwareSystemPhotoCategories('车位引导系统','ACMS').missingFields.length);
});
test('真实调试GET展示旧新模板差异，保留旧附件且不自动制造完成状态',async()=>{
  const subsystem=base('停车收费系统','ACMS',['0','1']),draft=draftFor(subsystem);
  const oldKey='sub:'+subsystem.id+':server';draft.files[oldKey]=[debugFile];
  const original={appointmentAt:now,visits:[active()],draft,done:['devices']};
  const f=setup(subsystem,original);
  const read=await f.get();
  assert.equal(read.templateChanges.length,1);
  assert.deepEqual(read.templateChanges[0].previous,['0','1']);
  assert.deepEqual(read.templateChanges[0].current,['0']);
  assert.equal(debuggingNodeComplete(read,read.state.draft,'devices'),false);
  assert.deepEqual(f.state.done,['devices']); // GET projection did not rewrite stored state.
  assert.equal(f.row.deliveryRevision,0);assert.equal(f.snapshots.length,0);
  await assert.rejects(f.send({action:'receipt'}),/模板已更新/);
  await f.send({action:'save',draft});
  assert.deepEqual(f.state.draft.files[oldKey],[debugFile]);
  const removed=structuredClone(draft);delete removed.files[oldKey];
  await assert.rejects(f.send({action:'save',draft:removed}),/旧模板附件须保留/);
  await f.send({action:'task',task:'devices',draft});
  const verified=await f.get();
  assert.deepEqual(verified.templateChanges,[]);
  assert.equal(debuggingNodeComplete(verified,verified.state.draft,'devices'),true);
  assert.deepEqual(verified.state.deviceTemplates[subsystem.id].photoCategories,['0']);
  assert.deepEqual(f.state.draft.files[oldKey],[debugFile]);
});
test('已提交旧快照按旧分类只读显示，不受正式档案新分类覆盖',async()=>{
  const subsystem=base('停车收费系统','ACMS',['1']),draft=draftFor(subsystem);
  const f=setup(subsystem,{appointmentAt:now,visits:[active()],draft,done:['devices'],receiptAt:now});
  const before=structuredClone(f.state);
  const read=await f.get('manager',true);
  assert.deepEqual(read.fields.subsystems[0].photoCategories,['1']);
  assert.ok(subsystemPhotoRules(read.fields.subsystems[0]).rules.some(rule=>rule.key==='guideScreen'));
  assert.deepEqual(read.templateChanges,[]);
  assert.deepEqual(f.state,before);assert.equal(f.snapshots.length,0);
});
test('新提交的模板快照在档案后来改分类后保持不变',async()=>{
  const subsystem=base(),draft=draftFor(subsystem);
  const f=setup(subsystem,{appointmentAt:now,visits:[active()],draft,done:['devices'],receiptAt:now,
    deviceTemplates:{[subsystem.id]:{softwareSystem:'车位引导系统',photoCategories:['1']}}});
  const read=await f.get();
  assert.deepEqual(read.fields.subsystems[0].photoCategories,['1']);
  assert.ok(subsystemPhotoRules(read.fields.subsystems[0]).rules.some(rule=>rule.key==='guideScreen'));
  assert.deepEqual(f.state.deviceTemplates[subsystem.id].photoCategories,['1']);
});
test('真实回单持久化模板快照，之后方案或软件系统变化不重写提交事实',async()=>{
  const subsystem=base(),state=completed(),newDraft=draftFor(subsystem);
  state.draft={values:{...state.draft.values,...newDraft.values},files:{training:[debugFile],...newDraft.files}};
  delete state.draft.values['subsystem:44444444-4444-4444-8444-444444444444'];
  const f=setup(subsystem,state);
  await f.send({action:'receipt'});
  assert.deepEqual(f.state.deviceTemplates[subsystem.id].photoCategories,['0']);
  assert.ok(f.state.receiptAt);
  const snapshot=structuredClone(f.snapshots.at(-1));
  f.fieldDoc.subsystems[0]={...base('车位引导系统','MPGS',['1']),solutionTags:['车位引导']};
  const read=await f.get();
  assert.deepEqual(read.fields.subsystems[0].photoCategories,['0']);
  assert.ok(subsystemPhotoRules(read.fields.subsystems[0]).rules.some(rule=>rule.key==='deviceSide'));
  assert.deepEqual(f.snapshots.at(-1),snapshot);
});
test('新流程保存模板基线后方案改变不产生模板变更或重新要求完成',async()=>{
  const subsystem=base(),f=setup(subsystem,{appointmentAt:now,visits:[active()]});
  await f.send({action:'save',draft:draftFor(subsystem)});
  f.fieldDoc.subsystems[0].solutionTags=['车位引导'];
  f.fieldDoc.subsystems[0].legacyPhotoCategories=['1'];
  const read=await f.get();
  assert.deepEqual(read.templateChanges,[]);
  assert.deepEqual(read.fields.subsystems[0].photoCategories,['0']);
});
test('历史已提交出入口模板恢复后清除新分类缺项，审核读取与原影像校验一致',async()=>{
  const row={record_id:'recTemplate',fields:{'业务系统名称':'历史名称','软件类型':'其他','所属项目':['recP'],'解决方案标签':['出入口']}};
  const reader=new DeliverySubsystemReader({}, {batchGet:async()=>[row]}, {});
  const [live]=await reader.selected(['base:recTemplate'],'project-1','test','recP');
  assert.ok(live.missingFields.includes('缺少明确的影像执行分类'));
  const original=base(),draft=draftFor(original);
  for(const deviceTemplates of [undefined,{[live.id]:{softwareSystem:'停车收费系统',photoCategories:['0']}}]){
    const f=setup(live,{appointmentAt:now,visits:[active()],draft,done:['devices'],receiptAt:now,deviceTemplates});
    const before=structuredClone(f.state);
    const read=await f.get('manager',true);
    assert.deepEqual(read.fields.subsystems[0].photoCategories,['0']);
    assert.deepEqual(read.fields.subsystems[0].missingFields,[]);
    assert.deepEqual(subsystemPhotoRules(read.fields.subsystems[0]).errors,[]);
    assert.deepEqual(debuggingPhotoErrors(read.state.draft,read.fields.subsystems),[]);
    assert.deepEqual(f.state,before);
    assert.equal(f.snapshots.length,0);
  }
});
test('历史模板恢复时重新校验旧类别并保留归属和档案读取错误',async()=>{
  const {applyDeviceTemplateView}=require('../dist/shared/delivery-source/debug-template-state.js');
  const {debuggingState}=require('../dist/shared/delivery-source/debugging-execution.js');
  const current=base('未知系统','其他',[]);
  current.missingFields=[...subsystemPhotoRules({...current,missingFields:[]}).errors,
    '所属项目必须唯一','正式子系统项目归属已变化或工单项目映射缺失','正式档案读取失败，请刷新重试'];
  for(const oldCategories of [['0'],[],['unknown']]){
    const fields={subsystems:[structuredClone(current)]};
    const state=debuggingState.parse({receiptAt:now,deviceTemplates:{
      [current.id]:{softwareSystem:'停车收费系统',photoCategories:oldCategories},
    }});
    applyDeviceTemplateView(fields,state);
    const restored=fields.subsystems[0];
    assert.ok(restored.missingFields.includes('所属项目必须唯一'));
    assert.ok(restored.missingFields.includes('正式子系统项目归属已变化或工单项目映射缺失'));
    assert.ok(restored.missingFields.includes('正式档案读取失败，请刷新重试'));
    assert.ok(!restored.missingFields.some(error=>error.startsWith('软件系统未支持')));
    assert.equal(restored.missingFields.includes('缺少明确的影像执行分类'),oldCategories.length===0);
    assert.equal(restored.missingFields.includes('未知影像执行分类：unknown'),oldCategories.includes('unknown'));
  }
});
