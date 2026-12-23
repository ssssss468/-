// 工单状态推导视图校验（开发工单 02）：同输入必同输出、覆盖全部存储状态 × 节点组合、与现状展示函数逐字对齐。
// 运行：node scripts/check-ticket-state-derivation.cjs
const fs = require('fs'), path = require('path'), Module = require('module'), assert = require('assert/strict');
const root = path.resolve(__dirname, '..'), ts = require(root + '/node_modules/typescript');
const cache = new Map();
function shared(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module); cache.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const req = m.require.bind(m);
  m.require = id => id.startsWith('.') ? shared(path.resolve(path.dirname(file), id) + '.ts') : req(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return m.exports;
}
const D = shared(root + '/shared/delivery-source/ticket-state-derivation.ts');
const api = shared(root + '/shared/delivery-source/api.interface.ts');
const S = shared(root + '/shared/delivery-source/node-states.ts');

// ---------- 现状展示函数对照基准（口径与 api.interface.ts 的 getTicketStatusLabel 完全一致） ----------
const CURRENT_LABEL = (status, currentNode) => {
  if (['closed', 'pending_follow_up', 'pending_settle'].includes(status)) return '已完成';
  if (currentNode === 'construction') {
    if (status === 'pending_internal_acceptance') return '待审核';
    if (status === 'pending_customer_acceptance') return '待施工客户评价';
    if (status === 'in_progress') return '施工中';
    if (['pending_accept', 'accepted', 'appointed'].includes(status)) return '待施工';
  }
  if (currentNode === 'debugging') {
    if (status === 'pending_dispatch') return '待关联子系统';
    if (['pending_accept', 'accepted', 'appointed', 'in_progress'].includes(status)) return '待调试';
    if (status === 'pending_customer_acceptance') return '待客户评价';
    if (status === 'pending_acceptance' || status === 'pending_internal_acceptance') return '待审核';
  }
  if (status === 'completed') return '已完成';
  return api.TICKET_STATUS_LABELS[status] ?? status;
};

// ---------- 1. 全组合对齐：全部 17 个存储状态 × {null,construction,debugging,acceptance} ----------
const STATUSES = api.TICKET_STATUSES;
const NODES = [null, 'construction', 'debugging', 'acceptance'];
let aligned = 0, deliberate = 0;
for (const status of STATUSES) {
  for (const node of NODES) {
    const got = D.deriveDeliveryTicketState({ status, currentNode: node, ticketType: 'delivery' });
    assert(got, status + '/' + node + ' 推导结果为空');
    const want = CURRENT_LABEL(status, node);
    if (status === 'in_progress' && node === 'acceptance') {
      // 有意差异（全表唯一）：现状显示通用文案「进行中」，推导视图按节点状态机口径修正为「验收办理中」
      assert.equal(got.label, '验收办理中', '验收 in_progress 有意差异点');
      assert.equal(got.state, 'in_progress');
      assert(got.node && got.node.node === 'acceptance' && got.node.state === 'in_progress');
      deliberate++;
      continue;
    }
    assert.equal(got.label, want, 'label 不一致: ' + status + '/' + node + ' 推导=' + got.label + ' 现状=' + want);
    aligned++;
    // 非交付工单一律返回 null
    assert.equal(D.deriveDeliveryTicketState({ status, currentNode: node, ticketType: 'after_sales' }), null);
  }
}
assert.equal(deliberate, 1, '有意差异点应有且仅有 1 处');
console.log('对齐组合:', aligned, '| 有意差异:', deliberate);

// ---------- 2. 纯函数：同输入必同输出 ----------
const sample = { status: 'pending_internal_acceptance', currentNode: 'construction', ticketType: 'delivery' };
assert.deepEqual(D.deriveDeliveryTicketState(sample), D.deriveDeliveryTicketState({ ...sample }));

// ---------- 3. 关键口径抽查 ----------
assert.deepEqual(D.deriveDeliveryTicketState({ status: 'pending_project', ticketType: 'delivery' }),
  { state: 'pending_project', label: '待关联项目', node: null });
// 施工审核中：state 保留存储键 pending_internal_acceptance（零迁移），节点状态为 in_review
const cr = D.deriveDeliveryTicketState({ status: 'pending_internal_acceptance', currentNode: 'construction', ticketType: 'delivery' });
assert.equal(cr.state, 'pending_internal_acceptance');
assert.equal(cr.label, '待审核');
assert.deepEqual(cr.node, { node: 'construction', state: 'in_review', label: '待审核' });
// 完成类全部归并「已完成」，无节点状态
for (const st of ['completed', 'closed', 'pending_follow_up', 'pending_settle']) {
  const r = D.deriveDeliveryTicketState({ status: st, currentNode: null, ticketType: 'delivery' });
  assert.equal(r.state, 'completed'); assert.equal(r.label, '已完成'); assert.equal(r.node, null);
}
// 无节点/未知组合退化为顶层标签，不造值
const unk = D.deriveDeliveryTicketState({ status: 'in_progress', currentNode: null, ticketType: 'delivery' });
assert.equal(unk.label, '进行中'); assert.equal(unk.node, null);

// ---------- 4. 覆盖性：真实可达与历史遗留组合都必须定位到节点状态（不得落兜底） ----------
// 可达性依据 ticket-flow / construction-execution / debugging-execution / acceptance-execution 的实际写入点。
const REACHABLE = {
  construction: ['pending_dispatch', 'pending_construction', 'in_progress', 'pending_internal_acceptance', 'pending_customer_acceptance'],
  debugging: ['pending_subsystem', 'pending_dispatch', 'pending_debugging', 'in_progress',
    'pending_customer_acceptance', 'pending_internal_acceptance', 'pending_acceptance'],
  acceptance: ['pending_acceptance', 'in_progress'],
};
// completed 由完成类分支统一归并（不定位节点状态），已在全组合对齐中验证。
for (const [node, sts] of Object.entries(REACHABLE)) {
  for (const st of sts) {
    const r = D.deriveDeliveryTicketState({ status: st, currentNode: node, ticketType: 'delivery' });
    assert(r.node, node + ' 节点真实状态 ' + st + ' 未定位到节点状态（不应落兜底）');
  }
}
for (const st of ['pending_accept', 'accepted', 'appointed']) {
  for (const node of ['construction', 'debugging']) {
    assert(D.deriveDeliveryTicketState({ status: st, currentNode: node, ticketType: 'delivery' }).node,
      '历史遗留 ' + st + '@' + node + ' 缺映射');
  }
}
// 验收节点的售后派单遗留状态属脏数据：有意落兜底，保留现状文案（待接单/已接单/已预约），不洗白
for (const st of ['pending_accept', 'accepted', 'appointed']) {
  const r = D.deriveDeliveryTicketState({ status: st, currentNode: 'acceptance', ticketType: 'delivery' });
  assert.equal(r.node, null, '验收节点脏数据 ' + st + ' 不应定位到节点状态');
  assert.equal(r.label, api.TICKET_STATUS_LABELS[st]);
}

// ---------- 5. 节点状态键必须都在 node-states 声明过 ----------
for (const node of S.DELIVERY_TASK_NODES) {
  const declared = Object.keys(S.DELIVERY_NODE_STATE_LABELS[node]);
  for (const st of api.TICKET_STATUSES) {
    const r = D.deriveDeliveryTicketState({ status: st, currentNode: node, ticketType: 'delivery' });
    if (r.node && r.node.node === node) {
      assert(declared.includes(r.node.state), '节点状态键未声明: ' + node + '/' + r.node.state + ' (来自 ' + st + ')');
    }
  }
}

console.log('PASS: 工单状态推导视图校验通过（全组合对齐 + 有意差异 1 处 + 纯函数 + 覆盖性 + 状态键声明校验）');
