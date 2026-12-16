const assert = require('node:assert/strict');
const {fixture,completed,now} = require('./check-debugging-inspection-service.cjs');
let checks = 0;
const equal = (actual, expected) => { assert.deepEqual(actual, expected); checks++; };
const rejects = async (promise, pattern) => { await assert.rejects(promise, pattern); checks++; };

(async () => {
  let f = fixture({needConstruction:false});
  equal((await f.get()).inspectionContext.checklistStatus, 'not_applicable');
  const draft = {values:{equipmentConsistent:'一致'},files:{}};
  await f.send({action:'save',draft});
  equal(f.state.draft, draft);
  await f.send({action:'task',task:'inspection',draft});
  equal(f.state.done, ['inspection']);
  equal((await f.get()).state.draft, draft);
  equal((await f.get('reviewer',true)).state.draft, draft);

  f = fixture({needConstruction:false});
  await rejects(f.send({action:'task',task:'inspection',draft:{values:{equipmentConsistent:'不一致'},files:{}}}), /不一致说明/);
  equal(f.snapshots.length, 0);
  await f.send({action:'task',task:'inspection',draft:{values:{equipmentConsistent:'不一致',inconsistentNote:'设备增加'},files:{}}});
  equal(f.state.done, ['inspection']);
  // Hidden legacy fields survive saves and are not interpreted as current required input.
  const legacyDraft = {values:{equipmentConsistent:'一致',constructionResult:'我司施工不合格',abnormalNote:'历史施工异常'},files:{}};
  await f.send({action:'save',draft:legacyDraft});
  equal(f.state.draft.values.constructionResult, '我司施工不合格');
  equal(f.state.draft.values.abnormalNote, '历史施工异常');
  await f.send({action:'task',task:'inspection',draft:legacyDraft});
  equal(f.state.done, ['inspection']);
  const historical = {values:{equipmentConsistent:'一致',constructionResult:'旧枚举值',abnormalNote:'历史留档'},files:{}};
  await f.send({action:'save',draft:historical});
  equal((await f.get()).state.draft.values, historical.values);
  equal(f.state.draft.values, historical.values);

  const state = completed();
  delete state.draft.values.constructionResult;
  delete state.draft.values.abnormalNote;
  f = fixture({needConstruction:false,state});
  await f.send({action:'receipt'});
  equal(f.row.status, 'pending_customer_acceptance');
  equal(!!f.state.receiptAt, true);
  equal(!!f.state.customerToken, true);
  equal(f.state.draft.values.constructionResult, undefined);

  f = fixture({needConstruction:false});
  await rejects(f.send({action:'task',task:'inspection',draft}, 'other'), /调试人员/);
  equal(f.row.deliveryRevision, 0);
  f = fixture({needConstruction:true});
  // Reuse a genuine legacy, submitted construction record while preserving its schema defaults.
  f.row.constructionExecution.submittedAt = now;
  await rejects(f.send({action:'task',task:'inspection',draft}), /施工结果/);
  await rejects(f.send({action:'task',task:'inspection',draft:{values:{equipmentConsistent:'一致',constructionResult:'非我司施工不合格'},files:{}}}), /异常说明/);
  await rejects(f.send({action:'save',draft:legacyDraft}), /不可选择/);
  await f.send({action:'task',task:'inspection',draft:{values:{equipmentConsistent:'一致',constructionResult:'合格'},files:{}}});
  equal(f.state.done, ['inspection']);

  f = fixture({needConstruction:false});
  f.fieldDoc.needConstruction = null;
  equal((await f.get()).inspectionContext.checklistStatus, 'unavailable');
  await rejects(f.send({action:'task',task:'inspection',draft}), /施工结果.*读取失败/);
  equal(f.snapshots.length, 0);
  console.log(`PASS ${checks} real-service assertions for applicable inputs, save/refresh/review, receipt, history, unknown requirements and authorization`);
})().catch(error => { console.error(error); process.exitCode = 1; });
