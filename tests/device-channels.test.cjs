const test = require('node:test');
const assert = require('node:assert/strict');
const {fixture,completed} = require('../scripts/check-debugging-inspection-service.cjs');
const {deviceGroups} = require('../dist/shared/delivery-source/device-channels.js');
const {createSubsystemSchema} = require('../dist/shared/subsystem-management.js');
const {debuggingNodeComplete} = require('../dist/shared/delivery-source/task-submit-validation.js');
const {debuggingSaveFields} = require('../dist/shared/delivery-source/debugging-save-fields.js');
const file = name => ({name,url:`https://files.test/${name}`,filePath:`debugging/order-1/${name}`});
test('only parking requires a count, optional counts must still be positive integers', () => {
  const base = {requestId:crypto.randomUUID(),projectId:'recP',name:'停车场',softwareSystem:'停车收费系统',softwareType:'ACMS'};
  for (const channelCount of [undefined,null,0,-1,1.5]) assert.equal(createSubsystemSchema.safeParse({...base,channelCount}).success,false);
  assert.equal(createSubsystemSchema.parse({...base,channelCount:2}).channelCount,2);
  assert.equal(createSubsystemSchema.parse({...base,softwareSystem:'车位引导系统',softwareType:'MPGS'}).channelCount,null);
});
test('two independent channels survive save and reload, block incomplete receipt, and appear in review', async () => {
  const state=completed();
  const id='44444444-4444-4444-8444-444444444444';
  const system={id,name:'测试停车场',productType:'停车收费系统',systemSoftware:'ACMS',channelCount:2};
  for (const key in state.draft.files) if(key.startsWith('sub:')) delete state.draft.files[key];
  const f=fixture({state,subsystems:[system]});
  f.fieldDoc.values.constructionChecklistUrl='https://files.test/list.pdf';
  f.fieldDoc.values.subsystemCounts=[{subsystemId:id,channelCount:2,carparkCount:null}];
  const draft=structuredClone(state.draft);
  const groups=deviceGroups(system);
  function fill(index){
    const group=groups[index];
    draft.values[group.valueKey]='调试记录'+index;
    for(const r of group.photos) if(r.required) draft.files[r.fileKey]=Array.from({length:r.min},(_,i)=>file(`${index}-${r.key}-${i}.png`));
  }
  fill(0);
  draft.files.constructionConfirmation=[file('first.jpg')];
  await f.send({action:'save',draft});
  const view=await f.get();
  assert.equal(view.fields.values.subsystemCounts[0].channelCount,2);
  assert.equal(debuggingNodeComplete(view,view.state.draft,'devices'),false);
  assert.equal(view.state.draft.values[groups[0].valueKey],'调试记录0');
  assert.equal(view.state.draft.values[groups[1].valueKey],undefined);
  draft.files.constructionConfirmation=[file('second.jpg')];
  await assert.rejects(f.send({action:'task',task:'devices',draft}),/通道 2/);
  await f.send({action:'task',task:'inspection',draft});
  await assert.rejects(f.send({action:'receipt'}),/通道 2/);
  fill(1);
  await f.send({action:'task',task:'devices',draft});
  await f.send({action:'receipt'});
  const review=await f.get('reviewer',true);
  assert.ok(review.state.receiptAt);
  assert.match(debuggingSaveFields(review,draft).files.at(-1).label,/通道 2/);
  for (const group of groups) assert.deepEqual(review.state.draft.files[group.photos[0].fileKey],draft.files[group.photos[0].fileKey]);
});
