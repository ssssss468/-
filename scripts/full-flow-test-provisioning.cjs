#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const repoRoot = path.resolve(__dirname, '..');
const defaultStateRoot = path.join(repoRoot, '.scratch/full-flow-test-provisioning/state');
const stateRoot = () => process.env.FULL_FLOW_TEST_STATE_ROOT || defaultStateRoot;

const PROVIDER_ARCHIVE = {
  base: 'VswwbhMI8ajShCsrhzpcjBHbnve',
  table: 'tbli5zmdEcO7A6mN',
  fields: ['服务商名称', '准入状态'],
};
const PROVIDER_CONTACTS = {
  base: 'VswwbhMI8ajShCsrhzpcjBHbnve',
  table: 'tblkpYhWlXsiz8jN',
  fields: ['姓名', '服务商ID', '角色状态'],
};
const SERVICE_STAFF = {
  base: 'BmOzb7BCTaqLOosyCTecMi2Enkh',
  table: 'tblJXWZCI0P0VaWE',
  identityFields: ['姓名', '妙搭用户ID', '飞书OpenID'],
  writeFields: ['人员类型', '状态'],
};
const SERVICE_GRIDS = {
  base: 'BmOzb7BCTaqLOosyCTecMi2Enkh',
  table: 'tblCYMNvjCMYCSG7',
  fields: ['网格名称', '省', '市', '区／县', '所属镇街', '网格负责人', '状态'],
};
const REVIEW_CHATS = {
  construction: 'oc_aa6a442be96f502a99377d5ce694404b',
  debugging: 'oc_4068d8931f91ab6466f68b934b56c1c8',
};
const PROVIDER_ASSIGNMENT_CHAT = 'oc_85611d96e77ec3739739fa503cdfa6ae';
const PROJECT_ASSOCIATION_CHAT = 'oc_c50fb9f3ebb8196e716c31fcd6477174';

function chatTargets(input = {}) {
  const value = (override, fallback) => {
    const chatId = override || fallback;
    if (!/^oc_[A-Za-z0-9]+$/.test(chatId)) throw new Error('群 ID 必须以 oc_ 开头：' + chatId);
    return chatId;
  };
  return {
    'project-association': value(input.projectChat, process.env.FULL_FLOW_TEST_PROJECT_ASSOCIATION_CHAT || PROJECT_ASSOCIATION_CHAT),
    'provider-assignment': value(input.providerChat, process.env.FULL_FLOW_TEST_PROVIDER_ASSIGNMENT_CHAT || PROVIDER_ASSIGNMENT_CHAT),
    'construction-review': value(input.constructionChat, process.env.FULL_FLOW_TEST_CONSTRUCTION_REVIEW_CHAT || REVIEW_CHATS.construction),
    'debugging-review': value(input.debugChat, process.env.FULL_FLOW_TEST_DEBUGGING_REVIEW_CHAT || REVIEW_CHATS.debugging),
  };
}

function text(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join('、');
  if (typeof value === 'object') {
    if ('text' in value) return text(value.text);
    if ('value' in value) return text(value.value);
    if ('name' in value) return text(value.name);
  }
  return '';
}

function recordIds(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    if ('link_record_ids' in value) return recordIds(value.link_record_ids);
    if ('record_ids' in value) return recordIds(value.record_ids);
  }
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === 'string' && /^rec[A-Za-z0-9]+$/.test(item)) return [item];
    if (Array.isArray(item)) return recordIds(item);
    if (item && typeof item === 'object') {
      if ('record_ids' in item) return recordIds(item.record_ids);
      if ('record_id' in item) return recordIds(item.record_id);
      if ('id' in item && typeof item.id === 'string' && /^rec[A-Za-z0-9]+$/.test(item.id)) return [item.id];
    }
    return [];
  });
}

function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

function slugify(value) {
  return value.trim().replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'person';
}

function readState(name) {
  const file = path.join(stateRoot(), slugify(name) + '.json');
  if (!fs.existsSync(file)) return { schema: 1, name, operations: [] };
  const state = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (state.schema !== 1 || !Array.isArray(state.operations)) throw new Error('开通状态文件不兼容，请人工核对后再继续');
  return state;
}

function saveState(name, state) {
  fs.mkdirSync(stateRoot(), { recursive: true });
  const file = path.join(stateRoot(), slugify(name) + '.json');
  fs.writeFileSync(file, JSON.stringify(state, null, 2) + '\n');
}

async function larkJson(pathname, { method = 'POST', body, token, query = '' } = {}) {
  const domain = process.env.FORCE_FRAMEWORK_ENVIRONMENT === 'boe' ? 'https://open.feishu-boe.cn' : 'https://open.feishu.cn';
  const response = await fetch(domain + '/open-apis/' + pathname + query, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('飞书返回格式异常：' + pathname);
  }
  if (!response.ok || result.code !== 0) {
    throw new Error('飞书请求失败：' + pathname + '，错误码 ' + String(result.code ?? response.status));
  }
  return result.data ?? {};
}

async function tenantToken(appId = process.env.LARK_APP_ID, appSecret = process.env.LARK_APP_SECRET) {
  if (!appId || !appSecret) throw new Error('缺少 LARK_APP_ID 或 LARK_APP_SECRET');
  const domain = process.env.FORCE_FRAMEWORK_ENVIRONMENT === 'boe' ? 'https://open.feishu-boe.cn' : 'https://open.feishu.cn';
  const response = await fetch(domain + '/open-apis/auth/v3/tenant_access_token/internal', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok || result.code !== 0 || !result.tenant_access_token) {
    throw new Error('飞书应用身份校验失败，错误码 ' + String(result.code ?? response.status));
  }
  return result.tenant_access_token;
}

async function searchRecords(source, fields, token, pageSize = 500) {
  const records = [];
  let cursor;
  for (let page = 0; page < 20; page += 1) {
    const query = '?' + new URLSearchParams({ page_size: String(pageSize), ...(cursor ? { page_token: cursor } : {}) });
    const data = await larkJson(`bitable/v1/apps/${source.base}/tables/${source.table}/records/search`, {
      body: { field_names: fields, automatic_fields: false },
      query,
      token,
    });
    if (!Array.isArray(data.items)) throw new Error('飞书 Base 搜索返回异常');
    records.push(...data.items);
    if (!data.has_more) return records;
    cursor = data.page_token;
    if (!cursor) break;
  }
  throw new Error('飞书 Base 分页范围过大');
}

async function createRecord(source, fields, token) {
  const query = '?' + new URLSearchParams({ client_token: crypto.randomUUID() });
  const data = await larkJson(`bitable/v1/apps/${source.base}/tables/${source.table}/records`, {
    body: { fields },
    query,
    token,
  });
  if (!data.record?.record_id) throw new Error('飞书 Base 写入回执缺少记录 ID');
  return data.record;
}

async function updateRecord(source, recordId, fields, token) {
  const data = await larkJson(`bitable/v1/apps/${source.base}/tables/${source.table}/records/${encodeURIComponent(recordId)}`, {
    method: 'PUT',
    body: { fields },
    token,
  });
  if (!data.record?.record_id) throw new Error('飞书 Base 更新回执缺少记录 ID');
  return data.record;
}

async function resolveUser(input, token) {
  if (!input.userId && !input.openId && !input.unionId) {
    throw new Error('必须提供 --user-id、--open-id 或 --union-id 之一；姓名不能作为唯一身份');
  }
  const value = input.userId || input.openId || input.unionId;
  const idType = input.userId ? 'user_id' : input.openId ? 'open_id' : 'union_id';
  const query = '?' + new URLSearchParams({ user_id_type: idType });
  const data = await larkJson('contact/v3/users/' + encodeURIComponent(value), { method: 'GET', query, token });
  const user = data.user;
  if (!user?.name || !user.open_id) throw new Error('指定人员不是可用的组织成员');
  const status = user.status ?? {};
  if (status.is_resigned || status.is_frozen || status.is_exited || status.is_activated === false) throw new Error('指定人员账号当前不可用');
  return { name: user.name, userId: user.user_id || input.userId || '', openId: user.open_id };
}

async function groupMembers(chatId, token, memberIdType = 'user_id') {
  const members = [];
  let cursor;
  for (let page = 0; page < 100; page += 1) {
    const query = '?' + new URLSearchParams({ member_id_type: memberIdType, page_size: '100', ...(cursor ? { page_token: cursor } : {}) });
    const data = await larkJson('im/v1/chats/' + encodeURIComponent(chatId) + '/members', { method: 'GET', query, token });
    if (!Array.isArray(data.items)) throw new Error('群成员返回异常：' + chatId);
    members.push(...data.items.map((item) => item.member_id).filter(Boolean));
    if (!data.has_more) return members;
    cursor = data.page_token;
    if (!cursor) break;
  }
  throw new Error('群成员范围过大：' + chatId);
}

async function addChatMember(chatId, memberId, memberIdType, token) {
  const query = '?' + new URLSearchParams({ member_id_type: memberIdType });
  await larkJson('im/v1/chats/' + encodeURIComponent(chatId) + '/members', {
    body: { id_list: [memberId] },
    query,
    token,
  });
}

function operation(state, action, status, detail = {}, before) {
  state.operations.push({ at: new Date().toISOString(), action, status, ...(before !== undefined ? { before } : {}), ...detail });
}

function uniqueByName(rows, name, label) {
  const matches = rows.filter((row) => text(row.fields['姓名'] || row.fields['服务商名称']) === name);
  if (matches.length > 1) throw new Error(label + '存在同名记录，请人工确认记录 ID');
  return matches[0];
}

function identityType(input) {
  return input.userId ? 'user_id' : input.openId ? 'open_id' : 'union_id';
}

async function plan(input) {
  const token = await tenantToken();
  const user = await resolveUser(input, token);
  const [providers, contacts, staffRows, grids] = await Promise.all([
    searchRecords(PROVIDER_ARCHIVE, [...PROVIDER_ARCHIVE.fields, '服务商ID'], token),
    searchRecords(PROVIDER_CONTACTS, PROVIDER_CONTACTS.fields, token),
    searchRecords(SERVICE_STAFF, [...SERVICE_STAFF.identityFields, ...SERVICE_STAFF.writeFields], token),
    searchRecords(SERVICE_GRIDS, SERVICE_GRIDS.fields, token),
  ]);
  const provider = uniqueByName(providers, user.name, '服务商档案');
  const providerId = text(provider?.fields['服务商ID']) || provider?.record_id || '';
  const contactMatches = contacts.filter((row) => text(row.fields['姓名']) === user.name);
  const contact = contactMatches.find((row) => text(row.fields['服务商ID']) === providerId) || contactMatches[0];
  const staffMatches = staffRows.filter((row) => text(row.fields['姓名']) === user.name);
  const staff = staffMatches.find((row) => text(row.fields['妙搭用户ID']) === user.userId || text(row.fields['飞书OpenID']) === user.openId) || staffMatches[0];
  const gridMatches = grids.filter((row) => recordIds(row.fields['网格负责人']).includes(staff?.record_id));
  if (gridMatches.length > 1) throw new Error('一个网格负责人匹配到多个网格，交付地址匹配会歧义');
  const idType = identityType(input);
  const memberId = idType === 'user_id' ? user.userId : user.openId;
  const chats = [];
  for (const [purpose, chatId] of Object.entries(chatTargets(input))) {
    const members = await groupMembers(chatId, token, idType);
    chats.push({ purpose, chatId, member: memberId, joined: members.includes(memberId) });
  }
  return {
    user,
    provider: provider ? { action: 'reuse', recordId: provider.record_id, providerId: providerId || provider.record_id, admission: text(provider.fields['准入状态']) } : { action: 'create', values: { 服务商名称: user.name, 准入状态: '通过' } },
    contact: contact ? { action: 'reuse', recordId: contact.record_id, roleStatus: text(contact.fields['角色状态']) } : { action: 'create', values: { 姓名: user.name, 角色状态: '启用' } },
    staff: staff ? { action: 'reuse', recordId: staff.record_id, currentUserId: text(staff.fields['妙搭用户ID']) } : { action: 'create', values: { 姓名: user.name, 人员类型: '外部', 状态: '在岗', 妙搭用户ID: user.userId, 飞书OpenID: user.openId } },
    grid: gridMatches[0] ? { action: 'reuse', recordId: gridMatches[0].record_id } : { action: 'blocked', reason: '未找到该人员作为负责人的有效网格；测试地址需匹配已有网格' },
    chats,
  };
}

async function apply(input) {
  const targets = chatTargets(input);
  const usingDefaults = targets['project-association'] === PROJECT_ASSOCIATION_CHAT
    || targets['provider-assignment'] === PROVIDER_ASSIGNMENT_CHAT
    || targets['construction-review'] === REVIEW_CHATS.construction
    || targets['debugging-review'] === REVIEW_CHATS.debugging;
  if (usingDefaults) throw new Error('apply 的四个群都必须显式指定测试群 ID；不允许默认写入正式群');
  const state = readState(input.name || input.userId || input.openId || input.unionId);
  const token = await tenantToken();
  const planned = await plan(input);
  const { provider, contact, staff, grid, chats, user } = planned;
  if (staff.action === 'reuse' && staff.currentUserId && staff.currentUserId !== user.userId) {
    throw new Error('同名服务人员已绑定其他账号，请人工确认档案，不能自动改绑');
  }
  if (provider.action === 'create') {
    const row = await createRecord(PROVIDER_ARCHIVE, provider.values, token);
    provider.recordId = row.record_id;
    provider.providerId = row.record_id;
    operation(state, 'create-provider-archive', 'done', { recordId: row.record_id, values: provider.values });
    saveState(input.name || user.name, state);
  } else {
    operation(state, 'reuse-provider-archive', 'done', { recordId: provider.recordId });
  }
  if (contact.action === 'create') {
    const providerId = provider.providerId || provider.recordId;
    const row = await createRecord(PROVIDER_CONTACTS, { ...contact.values, 服务商ID: providerId }, token);
    contact.recordId = row.record_id;
    operation(state, 'create-provider-contact', 'done', { recordId: row.record_id, values: { ...contact.values, 服务商ID: providerId } });
    saveState(input.name || user.name, state);
  } else {
    operation(state, 'reuse-provider-contact', 'done', { recordId: contact.recordId });
    saveState(input.name || user.name, state);
  }
  if (staff.action === 'create') {
    const row = await createRecord(SERVICE_STAFF, staff.values, token);
    staff.recordId = row.record_id;
    staff.action = 'created';
    operation(state, 'create-service-staff', 'done', { recordId: row.record_id, values: staff.values });
    saveState(input.name || user.name, state);
  } else {
    const before = { 妙搭用户ID: staff.currentUserId };
    const values = { 人员类型: '外部', 状态: '在岗', 妙搭用户ID: user.userId, 飞书OpenID: user.openId };
    await updateRecord(SERVICE_STAFF, staff.recordId, values, token);
    staff.action = 'updated';
    operation(state, 'bind-service-staff', 'done', { recordId: staff.recordId, values }, before);
    saveState(input.name || user.name, state);
  }
  if (grid.action === 'blocked') operation(state, 'check-grid', 'blocked', { reason: grid.reason });
  else operation(state, 'check-grid', 'done', { recordId: grid.recordId });
  saveState(input.name || user.name, state);
  for (const chat of chats) {
    if (chat.joined) {
      operation(state, 'check-chat-member', 'done', { chatId: chat.chatId, purpose: chat.purpose });
      continue;
    }
    const memberIdType = identityType(input);
    await addChatMember(chat.chatId, chat.member, memberIdType, token);
    operation(state, 'add-chat-member', 'done', { chatId: chat.chatId, purpose: chat.purpose, memberIdType });
    saveState(input.name || user.name, state);
  }
  saveState(input.name || user.name, state);
  return { user, provider, contact, staff, grid, chats };
}

function summarize(result) {
  return {
    person: result.user,
    roles: {
      providerArchive: result.provider.action,
      providerContact: result.contact.action,
      serviceStaff: result.staff.action,
      gridManager: result.grid.action,
    },
    chats: result.chats.map((chat) => ({ purpose: chat.purpose, chatId: chat.chatId, joined: chat.joined })),
    blockers: [
      ...(result.grid.action === 'blocked' ? [result.grid.reason] : []),
      ...result.chats.filter((chat) => !chat.joined).map((chat) => '尚未加入测试群：' + chat.purpose),
    ],
  };
}

async function main(argv) {
  const command = argv[2];
  const args = argv.slice(3);
  const get = (name) => {
    const index = args.indexOf('--' + name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  loadEnv(path.join(repoRoot, '.env.local'));
  const input = { name: get('name'), userId: get('user-id'), openId: get('open-id'), unionId: get('union-id') };
  if (get('project-chat')) input.projectChat = get('project-chat');
  if (get('provider-chat')) input.providerChat = get('provider-chat');
  if (get('construction-chat')) input.constructionChat = get('construction-chat');
  if (get('debug-chat')) input.debugChat = get('debug-chat');
  const confirmed = args.includes('--confirm');
  if (command === 'plan') {
    console.log(JSON.stringify(summarize(await plan(input)), null, 2));
    return;
  }
  if (command === 'apply') {
    if (!confirmed) throw new Error('apply 会创建或更新真实档案，必须加 --confirm 才能执行');
    console.log(JSON.stringify(summarize(await apply(input)), null, 2));
    return;
  }
  if (command === 'status') {
    const name = input.name || input.userId || input.openId || input.unionId;
    console.log(JSON.stringify(readState(name), null, 2));
    return;
  }
  throw new Error('用法：node scripts/full-flow-test-provisioning.cjs <plan|apply|status> --user-id <人员ID> [--name <显示名>]');
}

if (require.main === module) {
  main(process.argv).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  chatTargets,
  larkJson,
  tenantToken,
  searchRecords,
  PROJECT_ASSOCIATION_CHAT,
  PROVIDER_ASSIGNMENT_CHAT,
  REVIEW_CHATS,
  loadEnv,
  plan,
  apply,
  groupMembers,
  readState,
  saveState,
  slugify,
  summarize,
  text,
  recordIds,
  uniqueByName,
};
