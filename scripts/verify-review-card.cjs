#!/usr/bin/env node
/**
 * 施工执行工单审核卡 · 飞书实发验证脚本
 *
 * 验证对象：construction-review-notifications.service.ts 的 associationCard() 调用
 *   - submit：施工执行提交后推「施工工单待审核」到施工审核群（REVIEW_CHAT）
 *   - reject：审核不通过推「施工审核未通过，请整改」给施工服务商（user_id 私聊）
 *
 * 设计原则：
 *   0. 默认工单 ID/工单号指向线上真实工单（SC-202612-055），保证卡片按钮能点开查看完整执行工单；
 *      早期默认用 'verify-<timestamp>' 假 ID，按钮跳到不存在的工单，页面打不开（2026-12-15 实测）；
 *   1. 卡片 JSON 与业务代码第 25 行逐字一致，避免验证脚本自己造一个"能对但不一样"的卡；
 *   2. 默认 dry-run，只预览不发送；实发必须显式 --send；
 *   3. 默认接收群是硬编码生产审核群，发它必须再加 --allow-production-chat，
 *      否则必须显式 --chat-id 指定测试群，防止误发生产；
 *   4. 凭证与 API 路径完全复刻 DeliveryBotService.token()/associationCard()；
 *   5. --self-test 用 mock fetch 自检，本地无飞书凭证也能验证脚本本身。
 *
 * 用法（在已注入 LARK/DELIVERY_BOT 凭证的运行环境执行）：
 *   node scripts/verify-review-card.cjs                                      # 预览卡片，不发送
 *   node scripts/verify-review-card.cjs --chat-id oc_测试群id --send          # 发到测试群（推荐）
 *   node scripts/verify-review-card.cjs --send --allow-production-chat       # 发到生产审核群（谨慎）
 *   node scripts/verify-review-card.cjs --kind reject --user-id ou_xxx --send # 验证打回私聊卡
 *   node scripts/verify-review-card.cjs --self-test                          # 自检，无需网络/凭证
 */
'use strict';

const crypto = require('node:crypto');
const assert = require('node:assert/strict');

// 与 construction-review-notifications.service.ts 保持一致
const REVIEW_CHAT = 'oc_aa6a442be96f502a99377d5ce694404b';
const APP_BASE = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/';
const API = 'https://open.feishu.cn/open-apis/';

// 线上真实工单，保证示例卡按钮可点开查看完整执行工单（canReview=false 时只读展示，符合预期）
const DEMO_TICKET_ID = '403082f3-3968-42bf-9db1-d5d317dc9de2';
const DEMO_TICKET_NO = 'SC-202612-055';
const DEMO_TICKET_TITLE = '江门鹤山荀山村 交付服务';

const HELP = `施工执行工单审核卡 · 飞书实发验证

参数：
  --kind submit|reject      卡片类型，默认 submit（审核群卡）
  --ticket-id <id>          工单 ID，影响卡片按钮 URL（默认线上真实工单 SC-202612-055）
  --ticket-no <no>          工单号，显示在卡片正文
  --title <text>            工单标题，显示在卡片正文
  --reason <text>           不通过原因（reject 默认填验证文案）
  --chat-id <id>            接收群 ID（覆盖默认生产审核群）
  --user-id <open_id>       接收人 open_id（reject 私聊链路，优先于 --chat-id）
  --uuid <uuid>             卡片去重 UUID，默认随机生成
  --send                    真实发送；不传则只预览
  --allow-production-chat   允许发往硬编码的生产审核群（与 --chat-id 二选一）
  --skip-chat-check         跳过群有效性/群成员预检
  --self-test               本地自检（mock fetch，无凭证无网络）
  --help                    显示本帮助

凭证来源（按业务优先级）：
  DELIVERY_BOT_APP_ID / DELIVERY_BOT_APP_SECRET
  LARK_APP_ID / LARK_APP_SECRET（仅当未设 DELIVERY_BOT_APP_ID 时生效）
`;

function parseArgs(argv) {
  const a = {
    kind: 'submit', send: false, allowProductionChat: false, skipChatCheck: false,
    selfTest: false, help: false,
  };
  const values = {
    '--ticket-id': 'ticketId', '--ticket-no': 'ticketNo', '--title': 'title',
    '--reason': 'reason', '--chat-id': 'chatId', '--user-id': 'userId', '--uuid': 'uuid',
  };
  const flags = {
    '--kind': 'kind', '--send': 'send', '--allow-production-chat': 'allowProductionChat',
    '--skip-chat-check': 'skipChatCheck', '--self-test': 'selfTest', '--help': 'help',
  };
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key in flags) {
      if (key === '--send' || key === '--allow-production-chat' || key === '--skip-chat-check' ||
          key === '--self-test' || key === '--help') {
        a[flags[key]] = true;
      } else {
        const v = argv[++i];
        if (!v) throw new Error(key + ' 缺少参数值');
        a[flags[key]] = v;
      }
    } else if (key in values) {
      const v = argv[++i];
      if (!v) throw new Error(key + ' 缺少参数值');
      a[values[key]] = v;
    } else {
      throw new Error('未知参数：' + key + '\n' + HELP);
    }
  }
  return a;
}

function credentials() {
  const appId = process.env.DELIVERY_BOT_APP_ID || process.env.LARK_APP_ID;
  const secret = process.env.DELIVERY_BOT_APP_SECRET ||
    (!process.env.DELIVERY_BOT_APP_ID ? process.env.LARK_APP_SECRET : undefined);
  const source = process.env.DELIVERY_BOT_APP_ID
    ? 'DELIVERY_BOT_APP_ID / DELIVERY_BOT_APP_SECRET'
    : (process.env.LARK_APP_ID ? 'LARK_APP_ID / LARK_APP_SECRET' : '（未注入）');
  return { appId, secret, source };
}

let tokenCache;

/** 复刻 DeliveryBotService.json()：code!==0 视为失败，401 清 token 缓存 */
async function api(path, { method = 'POST', body, token } = {}) {
  let response;
  try {
    response = await globalThis.fetch(API + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    throw new Error('飞书机器人连接失败：' + e.message);
  }
  const result = await response.json();
  if (!response.ok || result.code !== 0) {
    if (response.status === 401) tokenCache = undefined;
    throw new Error('飞书 API 失败 ' + path + ' → HTTP ' + response.status +
      ' code=' + result.code + (result.msg ? ' msg=' + result.msg : ''));
  }
  return result;
}

async function getToken() {
  if (tokenCache && tokenCache.expires > Date.now()) return tokenCache.value;
  const { appId, secret, source } = credentials();
  if (!appId || !secret) {
    throw new Error('未注入飞书机器人凭证（当前来源：' + source + '）。请在运行环境注入 ' +
      'LARK_APP_ID/LARK_APP_SECRET 或 DELIVERY_BOT_APP_ID/DELIVERY_BOT_APP_SECRET 后再实发。');
  }
  console.log('凭证来源：' + source);
  const t = await api('auth/v3/tenant_access_token/internal', {
    body: { app_id: appId, app_secret: secret },
  });
  if (!t.tenant_access_token) throw new Error('未返回 tenant_access_token');
  tokenCache = {
    value: t.tenant_access_token,
    expires: Date.now() + Math.max(0, (t.expire ?? 0) - 60) * 1000,
  };
  console.log('tenant_access_token 获取成功（值已脱敏）');
  return tokenCache.value;
}

/** 逐字复刻 construction-review-notifications.service.ts 第 25 行的卡片结构 */
function buildCard({ kind, ticketId, ticketNo, title, reason }) {
  const reject = kind === 'reject';
  return {
    header: {
      template: reject ? 'orange' : 'blue',
      title: {
        tag: 'plain_text',
        content: reject ? '施工审核未通过，请整改' : '施工工单待审核',
      },
    },
    elements: [
      {
        tag: 'div',
        text: {
          tag: 'plain_text',
          content: '工单号：' + ticketNo + '\n' + title +
            (reason ? '\n不通过原因：' + reason : '\n请查看完整执行工单并填写审核结果。'),
        },
      },
      {
        tag: 'action',
        actions: [{
          tag: 'button',
          type: 'primary',
          text: {
            tag: 'plain_text',
            content: reject ? '查看工单并整改' : '查看完整执行工单并审核',
          },
          url: APP_BASE + (reject ? 'delivery/m/work/' : 'delivery/construction-review/') + ticketId,
        }],
      },
    ],
  };
}

/** 复刻 DeliveryBotService.groupMember()：验证某用户是否在审核群（审核权限前提） */
async function groupMember(token, chatId, userId) {
  let cursor = '';
  for (let page = 0; page < 100; page++) {
    const r = await api('im/v1/chats/' + encodeURIComponent(chatId) +
      '/members?member_id_type=user_id&page_size=100' +
      (cursor ? '&page_token=' + encodeURIComponent(cursor) : ''), { method: 'GET', token });
    if (r.data?.items?.some((item) => item.member_id === userId)) return true;
    if (!r.data || !Array.isArray(r.data.items)) throw new Error('群成员校验返回异常');
    if (!r.data.has_more) return false;
    if (!r.data.page_token || r.data.page_token === cursor) throw new Error('群成员分页校验失败');
    cursor = r.data.page_token;
  }
  throw new Error('群成员校验范围过大');
}

async function describeChat(token, chatId) {
  const r = await api('im/v1/chats/' + encodeURIComponent(chatId), { method: 'GET', token });
  return r.data;
}

async function sendCard({ receiver, type, card, uuid }) {
  const token = await getToken();
  const r = await api('im/v1/messages?receive_id_type=' + type, {
    body: { receive_id: receiver, msg_type: 'interactive', content: JSON.stringify(card), uuid },
    token,
  });
  if (!r.data?.message_id) throw new Error('飞书未返回 message_id，发送结果不确定');
  return r.data;
}

function mockResponse(obj) {
  return { ok: true, status: 200, json: async () => obj };
}

/** 本地自检：mock 掉 fetch，验证构造/预检/发送链路与业务代码一致，不需要凭证和网络 */
async function selfTest() {
  const calls = [];
  const originalFetch = globalThis.fetch;
  process.env.DELIVERY_BOT_APP_ID = 'mock-app';
  process.env.DELIVERY_BOT_APP_SECRET = 'mock-secret';
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes('tenant_access_token')) {
      return mockResponse({ code: 0, tenant_access_token: 'mock-token', expire: 3600 });
    }
    if (url.includes('/members')) {
      return mockResponse({ code: 0, data: { items: [{ member_id: 'ou_mock_reviewer' }], has_more: false } });
    }
    if (url.includes('/chats/')) return mockResponse({ code: 0, data: { name: 'mock review group' } });
    return mockResponse({ code: 0, data: { message_id: 'om_mock_001' } });
  };
  try {
    tokenCache = undefined;

    const submitCard = buildCard({
      kind: 'submit', ticketId: 'ticket-1', ticketNo: 'A-001', title: '测试工单', reason: '',
    });
    assert.equal(submitCard.header.template, 'blue');
    assert.equal(submitCard.header.title.content, '施工工单待审核');
    assert.match(submitCard.elements[1].actions[0].url, /delivery\/construction-review\/ticket-1$/);
    assert.match(submitCard.elements[0].text.content, /请查看完整执行工单并填写审核结果。$/);

    const sent = await sendCard({ receiver: REVIEW_CHAT, type: 'chat_id', card: submitCard, uuid: 'uuid-1' });
    assert.equal(sent.message_id, 'om_mock_001');
    const msgCall = calls.find((c) => c.url.includes('im/v1/messages'));
    assert(msgCall, '缺少发消息调用');
    assert.equal(msgCall.url, API + 'im/v1/messages?receive_id_type=chat_id');
    const msgBody = JSON.parse(msgCall.init.body);
    assert.equal(msgBody.receive_id, REVIEW_CHAT);
    assert.equal(msgBody.msg_type, 'interactive');
    assert.equal(msgBody.uuid, 'uuid-1');
    assert.deepEqual(JSON.parse(msgBody.content), submitCard);

    const tokenCall = calls.find((c) => c.url.includes('tenant_access_token'));
    assert.equal(JSON.parse(tokenCall.init.body).app_id, 'mock-app');

    const rejectCard = buildCard({
      kind: 'reject', ticketId: 'ticket-2', ticketNo: 'A-002', title: '整改工单', reason: '照片缺失',
    });
    assert.equal(rejectCard.header.template, 'orange');
    assert.equal(rejectCard.header.title.content, '施工审核未通过，请整改');
    assert.match(rejectCard.elements[1].actions[0].url, /delivery\/m\/work\/ticket-2$/);
    assert.match(rejectCard.elements[0].text.content, /不通过原因：照片缺失$/);

    const chatInfo = await describeChat(tokenCache.value, REVIEW_CHAT);
    assert.equal(chatInfo.name, 'mock review group');
    assert.equal(await groupMember(tokenCache.value, REVIEW_CHAT, 'ou_mock_reviewer'), true);

    console.log('SELF-TEST PASS：卡片结构、token、预检、发送链路均符合业务代码');
    console.log('  - submit 蓝卡 + construction-review URL ✓');
    console.log('  - reject 橙卡 + m/work URL + 不通过原因 ✓');
    console.log('  - im/v1/messages receive_id_type / content / uuid ✓');
    console.log('  - 群信息预检 + 群成员校验 ✓');
  } finally {
    globalThis.fetch = originalFetch;
    tokenCache = undefined;
  }
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help) return console.log(HELP);
  if (a.selfTest) return selfTest();

  if (!['submit', 'reject'].includes(a.kind)) throw new Error('--kind 仅支持 submit 或 reject');
  const ticketId = a.ticketId || DEMO_TICKET_ID;
  const ticketNo = a.ticketNo || DEMO_TICKET_NO;
  const title = a.title || '【验证卡】' + DEMO_TICKET_TITLE;
  const reason = a.reason || (a.kind === 'reject' ? '【验证】模拟审核不通过原因' : '');
  const card = buildCard({ kind: a.kind, ticketId, ticketNo, title, reason });
  const uuid = a.uuid || crypto.randomUUID();

  console.log('===== 待发送卡片（与业务代码 construction-review-notifications.service.ts:25 一致） =====');
  console.log(JSON.stringify(card, null, 2));
  console.log('卡片 UUID：' + uuid);

  if (!a.send) {
    console.log('\nDRY-RUN：未发送。加 --send 实发；建议先 --chat-id <测试群ID> --send。');
    return;
  }

  const receiver = a.userId || a.chatId || REVIEW_CHAT;
  const type = a.userId ? 'user_id' : 'chat_id';
  if (!a.userId && !a.chatId && !a.allowProductionChat) {
    throw new Error('默认接收方是硬编码的生产施工审核群 ' + REVIEW_CHAT +
      '。为防误发，请显式 --chat-id <测试群ID>，或确认要发生产群时加 --allow-production-chat。');
  }
  console.log('\n目标接收方：' + (type === 'user_id' ? 'user_id=' : 'chat_id=') + receiver);

  const token = await getToken();

  if (!a.skipChatCheck) {
    if (type === 'chat_id') {
      const info = await describeChat(token, receiver);
      console.log('群预检通过：' + (info?.name || '(未返回群名称)'));
    } else {
      const isMember = await groupMember(token, REVIEW_CHAT, receiver);
      console.log('审核群成员预检：' + (isMember ? '是成员' : '不是成员（该用户无法审核工单，但可接收打回卡）'));
    }
  }

  const result = await sendCard({ receiver, type, card, uuid });
  console.log('\n发送成功：message_id=' + result.message_id);
  console.log('接下来请人工确认：① 群/个人实际收到卡；② 卡片按钮可点开对应工单页面；');
  console.log('③ 若需核对服务端日志，查 ticket_log 中 action=construction_review_notice 的记录。');
}

main().catch((e) => {
  console.error('\n验证失败：' + e.message);
  process.exitCode = 1;
});
