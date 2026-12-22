require('../scripts/register-server-ts.cjs');
require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, completed, now, debugFile } = require('../scripts/check-debugging-inspection-service.cjs');

function missingFixture(field) {
  return fixture({
    projectId: field === 'project' ? '' : 'project-1',
    subsystemIds: field === 'subsystem' ? [] : ['44444444-4444-4444-8444-444444444444'],
    operatorInfo: field === 'operator' ? '' : '运营方/管理方',
    state: { appointmentAt: now },
  });
}

test('签到不再受关联项目、子系统和运营方限制，正式调试执行仍需补齐三项资料', async () => {
  const actions = [
    { action:'depart', longitude:113, latitude:23 },
    { action:'sign', longitude:113, latitude:23 },
    { action:'task', task:'inspection', draft:{values:{},files:{}} },
    { action:'receipt' },
    { action:'temporary', longitude:113, latitude:23, draft:{values:{},files:{}}, file:debugFile },
  ];
  for (const field of ['project', 'subsystem', 'operator']) {
    for (const body of actions.slice(0, 2)) {
      const current = missingFixture(field);
      await current.send(body);
      assert.equal(current.snapshots.length, 1);
      assert.equal(current.row.deliveryRevision, 1);
    }
    for (const body of actions.slice(2)) {
      const current = missingFixture(field);
      await assert.rejects(current.send(body), /请先在 \/delivery\/associate\/order-1 补齐/);
      assert.equal(current.snapshots.length, 0);
      assert.equal(current.row.deliveryRevision, 0);
    }
  }
});

test('签到和签退不受审批及正式ParkCode门禁，其他执行动作仍受门禁', async () => {
  const { hasDebugExecution } = require('../server/modules/delivery/debug-readiness.service.ts');
  const point = { longitude:113, latitude:23 };
  for (const parallel of [false, true]) {
    const f = fixture({state:{appointmentAt:now}});
    const status = parallel ? 'pending_construction' : 'pending_debug_approval';
    Object.assign(f.row,{status,needConstruction:parallel,currentNode:parallel?'construction':'debugging'});
    f.service.readinessService = {
      inspect: async () => ({ready:false,status:'pending_debug_approval',reasons:['待审批']}),
      requireReady: async () => { throw Error('待审批'); },
    };
    await f.send({action:'depart',...point});
    await f.send({action:'sign',...point});
    await assert.rejects(f.send({action:'receipt'}),/待审批/);
    await assert.rejects(f.send({action:'checkout',...point,revision:0}),/刷新/);
    await assert.rejects(f.send({action:'checkout',...point},'other'),/调试人员/);
    await f.send({action:'checkout',...point});
    await f.send({action:'return',...point});
    assert.equal(f.row.status,status);
    assert.equal(f.state.visits[0].returned.address,'隔离测试地址');
    assert.equal(f.snapshots.length,4);
    for(const snapshot of f.snapshots) assert.equal(hasDebugExecution(snapshot.executionPayload),false);
    await f.send({action:'depart',...point});
    await f.send({action:'sign',...point});
    assert.equal(f.state.visits.length,2);
  }
});

test('历史执行记录的保护状态不能吞掉三字段复核', async () => {
  for (const field of ['project', 'subsystem', 'operator']) {
    const current = missingFixture(field);
    current.state = completed();
    current.service.readinessService = {
      inspect: async () => ({ ready:true, status:'pending_debugging', reason:'', reasons:[], targets:[], protected:true, preserved:true }),
      requireReady: async () => { throw new Error('历史保护不应先于三字段复核'); },
    };
    await current.send({ action:'depart', longitude:113, latitude:23 });
    assert.equal(current.snapshots.length, 1);
    assert.equal(current.row.deliveryRevision, 1);
  }
});

test('旧运营方接口遇实际执行记录拒绝，准备期草稿仍可保存', async () => {
  const executed = fixture();
  await assert.rejects(
    executed.service.saveOperatorInfo(executed.row.id, { revision:0, value:'绕过运营方' }, 'worker'),
    /已有调试执行记录/,
  );
  assert.equal(executed.snapshots.length, 0);

  const draft = fixture({ operatorInfo:'', projectId:'project-1', subsystemIds:['44444444-4444-4444-8444-444444444444'], debugMode:'onsite', state:{} });
  const saved = await draft.service.saveOperatorInfo(draft.row.id, { revision:0, value:'准备期运营方' }, 'worker');
  assert.equal(draft.row.deliveryFields.operatorInfo, '准备期运营方');
});
