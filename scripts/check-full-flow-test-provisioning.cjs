const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const temporaryRoot = path.join(root, '.scratch/full-flow-test-provisioning/state-test-temp');
process.env.FULL_FLOW_TEST_STATE_ROOT = temporaryRoot;
const provisioning = require('./full-flow-test-provisioning.cjs');

const stateFile = path.join(temporaryRoot, provisioning.slugify('测试人员') + '.json');
fs.rmSync(temporaryRoot, { recursive: true, force: true });
assert.equal(provisioning.readState('测试人员').operations.length, 0);
provisioning.saveState('测试人员', { schema: 1, name: '测试人员', operations: [{ action: 'create-provider-archive', status: 'done', recordId: 'rec_test' }] });
assert.equal(provisioning.readState('测试人员').operations.length, 1);
assert.equal(provisioning.readState('测试人员').operations.at(-1).status, 'done');

assert.equal(provisioning.text('名称'), '名称');
assert.equal(provisioning.text([{ text: '分段' }, { text: '合并' }]), '分段、合并');
assert.deepEqual(provisioning.recordIds([{ record_ids: ['recA'] }, [{ id: 'recB' }]]), ['recA', 'recB']);
assert.equal(provisioning.uniqueByName([{ fields: { 服务商名称: '张三' } }], '张三', '服务商档案').fields['服务商名称'], '张三');
assert.throws(() => provisioning.uniqueByName([{ fields: { 服务商名称: '张三' } }, { fields: { 服务商名称: '张三' } }], '张三', '服务商档案'), /同名/);

const testChats = ['oc_' + 'p'.repeat(32), 'oc_' + 'r'.repeat(32), 'oc_' + 'c'.repeat(32), 'oc_' + 'd'.repeat(32)];
assert.equal(Object.values(provisioning.chatTargets({
  projectChat: testChats[0],
  providerChat: testChats[1],
  constructionChat: testChats[2],
  debugChat: testChats[3],
})).join('|'), testChats.join('|'));
assert.throws(() => provisioning.chatTargets({ projectChat: 'bad' }), /oc_/);

const summary = provisioning.summarize({
  user: { name: '测试人员' },
  provider: { action: 'reuse' },
  contact: { action: 'created' },
  staff: { action: 'updated' },
  grid: { action: 'blocked', reason: '未匹配网格' },
  chats: [
    { purpose: 'project-association', chatId: 'oc_a', joined: false },
    { purpose: 'provider-assignment', chatId: 'oc_b', joined: true },
  ],
});
assert.deepEqual(summary.roles, { providerArchive: 'reuse', providerContact: 'created', serviceStaff: 'updated', gridManager: 'blocked' });
assert.deepEqual(summary.blockers, ['未匹配网格', '尚未加入测试群：project-association']);

async function main() {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  process.env.LARK_APP_ID = 'test-app';
  process.env.LARK_APP_SECRET = 'test-secret';
  process.env.FULL_FLOW_TEST_PROJECT_ASSOCIATION_CHAT = testChats[0];
  process.env.FULL_FLOW_TEST_PROVIDER_ASSIGNMENT_CHAT = testChats[1];
  process.env.FULL_FLOW_TEST_CONSTRUCTION_REVIEW_CHAT = testChats[2];
  process.env.FULL_FLOW_TEST_DEBUGGING_REVIEW_CHAT = testChats[3];
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), method: options?.method ?? 'POST' });
    const json = async (data) => ({ ok: true, json: async () => data });
    if (String(url).includes('/auth/v3/tenant_access_token/')) {
      return json({ code: 0, tenant_access_token: 'token', expire: 7200 });
    }
    if (String(url).includes('/contact/v3/users/user_1')) {
      return json({ code: 0, data: { user: { name: '张三', user_id: 'user_1', open_id: 'ou_test', status: { is_activated: true } } } });
    }
    if (String(url).includes('/records/search')) {
      if (String(url).includes('tbli5zmdEcO7A6mN')) return json({ code: 0, data: { items: [] } });
      if (String(url).includes('tblkpYhWlXsiz8jN')) return json({ code: 0, data: { items: [] } });
      if (String(url).includes('tblJXWZCI0P0VaWE')) return json({ code: 0, data: { items: [] } });
      if (String(url).includes('tblCYMNvjCMYCSG7')) return json({ code: 0, data: { items: [] } });
    }
    if (String(url).includes('/members?')) return json({ code: 0, data: { items: [{ member_id: 'user_1' }], has_more: false } });
    return json({ code: 999999, data: {} });
  };
  try {
    const plan = await provisioning.plan({ userId: 'user_1' });
    assert.equal(plan.user.name, '张三');
    assert.equal(plan.provider.action, 'create');
    assert.equal(plan.chats.length, 4);
    assert.ok(plan.chats.every((chat) => chat.joined));
    assert.deepEqual(plan.chats.map((chat) => chat.chatId), testChats);
    assert.deepEqual(provisioning.summarize(plan).blockers, ['未找到该人员作为负责人的有效网格；测试地址需匹配已有网格']);
  } finally {
    global.fetch = originalFetch;
    process.env = originalEnv;
    fs.rmSync(temporaryRoot, { recursive: true, force: true });
  }
}

main().then(() => {
  console.log('PASS: full-flow provisioning identity, state resume, source selection, chat routing and result summary');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
