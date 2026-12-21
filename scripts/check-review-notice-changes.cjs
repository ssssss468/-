// 审核通知改造校验（工单 15 配置化 + 17 未绑定兜底）：覆盖配置解析回退、失败策略、运维提醒卡与日志文案、服务接线。
// 运行：node scripts/check-review-notice-changes.cjs
const fs = require('fs'), path = require('path'), Module = require('module'), assert = require('assert/strict');
const root = path.resolve(__dirname, '..'), ts = require(root + '/node_modules/typescript');
const cache = new Map();
function shared(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module); cache.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const req = m.require.bind(m);
  m.require = id => {
    if (id.startsWith('.')) return shared(path.resolve(path.dirname(file), id) + '.ts');
    // 装饰器与 Nest 依赖按需 mock
    if (id === '@nestjs/common' || id.startsWith('@lark-apaas/') || id === 'drizzle-orm') {
      return new Proxy({}, { get: (t, k) => (k === 'Injectable' || k === 'Inject') ? () => (c) => c : (k === 'z') ? require('zod') : {} });
    }
    return req(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return m.exports;
}

const base = root + '/server/modules/delivery/legacy/modules/ticket/';
const P = shared(base + 'review-notice-policy.ts');
const C = shared(base + 'review-chat-config.ts');

// ---------- 1. 配置解析与回退（15 的基础，已在 19 覆盖，此处保回归） ----------
const good = { construction: 'oc_aaaaaaaaaaaaaaaaaaaaaaaaaaaa', debugging: 'oc_bbbbbbbbbbbbbbbbbbbbbbbbbbbb' };
assert.deepEqual(C.parseReviewChatsInput(good), good);
assert.deepEqual(C.resolveReviewChats(undefined), { ...C.DEFAULT_REVIEW_CHATS, source: 'default' });
const rb = C.resolveReviewChats('not-json');
assert.equal(rb.source, 'fallback'); assert.equal(rb.construction, C.DEFAULT_REVIEW_CHATS.construction);

// ---------- 2. 失败策略（21 已覆盖，保回归） ----------
const u = new P.ReviewNoticeUnboundError('x');
assert.equal(P.decideReviewNoticeFailure({ attempts: 0 }, u).terminal, 'unbound_identity');
assert.equal(P.decideReviewNoticeFailure({ attempts: 5 }, new Error('net')).state, 'pending'); // 内部 +1=6 < 7，仍重试
assert.equal(P.decideReviewNoticeFailure({ attempts: 7 }, new Error('net')).terminal, 'max_attempts');

// ---------- 3. 运维提醒卡（17）：文案只含工单号/标题/原因，不含内部标识 ----------
const card = P.reviewOpsAlertCard({ ticketNo: 'A-20261215-001', title: '测试工单', error: '施工服务商未绑定飞书身份' }, '施工');
assert.equal(card.header.template, 'red');
assert(card.header.title.content.includes('无法送达'));
const body = card.elements[0].text.content;
assert(body.includes('A-20261215-001') && body.includes('测试工单') && body.includes('绑定'));
// 不暴露 uuid/platformUserId 等内部标识
assert(!body.includes('uuid') && !body.includes('platformUserId') && !body.includes('staffId'));

// ---------- 4. 日志文案 ----------
assert(P.reviewNoticeLog({ state: 'sent' }, '施工').includes('已发送'));
assert(P.reviewNoticeLog({ state: 'failed', terminal: 'unbound_identity', ticketNo: 'T1', error: 'e' }, '调试').includes('终止'));
assert(P.reviewAlertLog({ alert: 'sent' }, '施工').includes('已推送'));
assert(P.reviewAlertLog({ alert: undefined }, '调试').includes('失败'));

// ---------- 5. 服务接线检查（源码级）：两服务都必须走 resolve()，不再用模块级常量发通知 ----------
for (const [f, kind] of [
  ['construction-review-notifications.service.ts', 'construction'],
  ['debugging-review-notifications.service.ts', 'debugging'],
]) {
  const src = fs.readFileSync(base + f, 'utf8');
  assert(src.includes('private chats:ReviewChatConfigService'), f + ' 未注入配置服务');
  assert(src.includes('const chats=await this.chats.resolve()'), f + ' flush 未走 resolve()');
  assert(src.includes('this.chats.resolve()'), f + ' 未调用 resolve');
  assert(src.includes('groupMember(chats.' + kind + ',id)'), f + ' 审核权限未走配置');
  assert(src.includes('let receiver=chats.' + kind), f + ' 推送接收方未走配置');
  assert(src.includes("reviewOpsAlertCard(job,'" + (kind === 'construction' ? '施工' : '调试') + "')"), f + ' 未发运维提醒卡');
  assert(src.includes("reviewAlertLog(job,'" + (kind === 'construction' ? '施工' : '调试') + "')"), f + ' 日志未区分提醒结果');
  // 未绑定终止后允许进 flush 队列发提醒（terminal 限定 + alert 空判定）
  assert(src.includes("terminal'='unbound_identity'"), f + ' flush 未限定 unbound_identity');
  assert(src.includes('"alert":null'), f + ' 缺 alert 超时重置');
}

// ---------- 6. 超时租约：sending 与 alert=sending 都有 120s 重置 ----------
for (const f of ['construction-review-notifications.service.ts', 'debugging-review-notifications.service.ts']) {
  const src = fs.readFileSync(base + f, 'utf8');
  assert(src.includes("alert:job.state==='failed'?'sending':job.alert"), f + ' 租约未标记 alert');
  assert((src.match(/::bigint<\$\{Date\.now\(\)\}/g) || []).length === 2, f + ' 超时重置 SQL 应有 2 条');
}

console.log('PASS: 审核通知改造校验通过（配置回退 + 失败策略 + 提醒卡文案 + 服务接线 + 租约重置）');
