require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { createHash } = require('node:crypto');

const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) {
    name = require('node:path').resolve(__dirname, '../dist/shared', name.slice(8));
  }
  return resolve.call(this, name, parent, ...rest);
};

const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DebugTaskNotificationService } = require('../dist/server/modules/delivery/debug-task-notification.service');
const { DebuggingTransferService } = require('../dist/server/modules/delivery/legacy/modules/ticket/debugging-transfer.service');
const { mobileTasks } = require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks');
const { ProviderAssignmentService } = require('../dist/server/modules/delivery/provider-assignment.service');
const { ServiceUnavailableException } = require('@nestjs/common');

const directoryId = (kind, value) => {
  const hash = createHash('sha256').update('delivery:' + kind + ':' + value).digest('hex');
  return hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) + '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
};

const id = '11111111-1111-4111-8111-111111111111';
const source = '22222222-2222-4222-8222-222222222222';
const replacement = '33333333-3333-4333-8333-333333333333';
const external = directoryId('staff', 'recExternal');
const externalProvider = directoryId('providers', 'provider-approved');
const chatId = 'oc_test01';
const deliveryBase = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery';
const executionUrl = deliveryBase + '/m/work/' + id + '?category=debugging&task=debugging';

function assertCardEntry(message, label, url) {
  const buttons = message.card.elements.filter(element => element.tag === 'action')
    .flatMap(element => element.actions);
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].tag, 'button');
  assert.equal(buttons[0].text.content, label);
  assert.equal(buttons[0].url, url);
}
const dialect = new PgDialect();
const camel = name => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function fixture({ fail = false, construction = false, externalBound = true } = {}) {
  const data = {
    dly_ticket: [{
      id, ticketNo: 'TEST-TRANSFER', title: '联调夹具', ticketType: 'delivery',
      projectId: 'project', deliveryRevision: 0,
      currentNode: construction ? 'construction' : 'debugging',
      status: construction ? 'pending_construction' : 'pending_debugging',
      dispatchMode: 'remote', needConstruction: construction, handlerStaffId: source,
      deliveryFields: {
        debugStaffId: source, constructionStaffId: construction ? source : '',
        projectManagerStaffId: replacement, debugProjectList: '资料',
      },
    }],
    dly_staff: [
      { id: source, name: '原调试人', status: 'active', staffType: 'internal_engineer', platformUserId: 'source' },
      { id: replacement, name: '新调试人', status: 'active', staffType: 'grid_staff', platformUserId: 'replacement' },
      { id: external, name: '外部承接人', status: 'active', staffType: 'provider_engineer', providerId: externalProvider, platformUserId: externalBound ? 'external' : null },
    ],
    dly_sys_param: [{
      id: 'config', paramKey: 'delivery-provider-group',
      paramValue: JSON.stringify({ target: 'group', chatId }),
    }],
    dly_ticket_log: [],
  };
  let sequence = 0;
  const matches = (row, predicate) => {
    const { sql, params } = dialect.sqlToQuery(predicate);
    for (const match of sql.matchAll(/COALESCE\("[^"]+"\."delivery_revision",0\)=\$(\d+)/g))
      if (row.deliveryRevision !== params[Number(match[1]) - 1]) return false;
    for (const match of sql.matchAll(/"([^"]+)"\s*=\s*\$(\d+)/g))
      if (row[camel(match[1])] !== params[Number(match[2]) - 1]) return false;
    for (const match of sql.matchAll(/"([^"]+)"\s+LIKE\s+\$(\d+)/g))
      if (!row[camel(match[1])]?.startsWith(params[Number(match[2]) - 1].split('%')[0])) return false;
    for (const match of sql.matchAll(/"([^"]+)" in \(([^)]+)\)/g))
      if (!match[2].split(', ').some(arg => row[camel(match[1])] === params[Number(arg.slice(1)) - 1])) return false;
    for (const match of sql.matchAll(/"([^"]+)" is not null/g))
      if (row[camel(match[1])] == null) return false;
    return true;
  };
  const db = {
    select: projection => ({ from: table => ({ where: predicate => {
      const query = Promise.resolve(data[getTableName(table)].filter(row => matches(row, predicate)).map(row =>
        projection ? Object.fromEntries(Object.entries(projection).map(([key, col]) => [key, row[camel(col.name)]])) : structuredClone(row)));
      query.orderBy = () => query;
      query.for = () => query;
      return query;
    } }) }),
    update: table => ({ set: patch => ({ where: predicate => {
      const apply = () => data[getTableName(table)].filter(row => matches(row, predicate)).map(row => {
        Object.assign(row, patch);
        return { id: row.id };
      });
      return { returning: async () => apply(), then: (done, fail) => Promise.resolve().then(apply).then(done, fail) };
    } }) }),
    insert: table => ({ values: values => {
      const rows = data[getTableName(table)];
      const upsert = patch => {
        const current = values.paramKey ? rows.find(row => row.paramKey === values.paramKey) : null;
        if (current) {
          if (patch) Object.assign(current, patch);
        } else rows.push({ id: String(++sequence), ...structuredClone(values) });
      };
      return {
        onConflictDoNothing: async () => upsert(),
        onConflictDoUpdate: async ({ set }) => upsert(set),
        then: (done, fail) => Promise.resolve().then(() => upsert()).then(done, fail),
      };
    } }),
    transaction: async callback => {
      const backup = structuredClone(data);
      try { return await callback(db); }
      catch (error) { Object.assign(data, backup); throw error; }
    },
  };
  const messages = [];
  const bot = {
    associationCard: async (receiver, card, uuid, type) => {
      if (fail) throw new Error('飞书测试发送失败');
      messages.push({ receiver, card, uuid, type });
      return { message_id: 'test-' + messages.length };
    },
    groupMember: async (group, user) => group === chatId && user === 'lark-construction-group',
  };
  const auth = { getBatchLarkUserIds: async users => users.map(user => 'lark-' + user) };
  const support = { getTicketOrThrow: async () => structuredClone(data.dly_ticket[0]) };
  const debugging = { actor: async user => data.dly_staff.find(person => person.platformUserId === user) };
  const notifications = new DebugTaskNotificationService(db, bot, auth);
  const directory = {
    providers: [{ record_id: 'recProvider', fields: { '服务商名称': '已准入服务商', '服务商ID': 'provider-approved', '准入状态': '通过' } }],
    contacts: [{ record_id: 'recExternal', fields: { '姓名': '外部承接人', '服务商ID': 'provider-approved', '角色状态': '启用' } }],
    failKey: null,
  };
  const reads = [];
  const base = { search: async (key, fields, _filter, cursor) => {
    reads.push({ key, fields, cursor });
    if (key === directory.failKey) throw new ServiceUnavailableException('交付基础资料读取失败');
    return { items: structuredClone(key === 'providerArchive' ? directory.providers : directory.contacts), has_more: false };
  } };
  const providers = new ProviderAssignmentService(db, base, bot, auth, {}, notifications, {});
  const service = new DebuggingTransferService(db, support, debugging, notifications, bot, auth, providers);
  return { data, service, messages, notifications, directory, reads, base, providers, restoreBot: () => { fail = false; } };
}

test('内部主调试人原单改派，兼任施工仍保留，按新人员发送一次个人通知并可显式补发', async () => {
  const { data, service, messages, notifications } = fixture({ construction: true });
  const info = await service.get(id, 'source', false);
  assert.equal(info.canTransfer, true);
  assert.deepEqual(info.internalOptions.map(person => person.id), [replacement]);
  await assert.rejects(service.internal(id, { revision: 0, staffId: replacement }, 'outsider', false), { status: 403 });
  await assert.rejects(service.internal(id, { revision: 0, staffId: external }, 'source', false), { status: 400 });
  await service.internal(id, { revision: 0, staffId: replacement }, 'source', false);
  const row = data.dly_ticket[0];
  assert.equal(row.deliveryFields.debugStaffId, replacement);
  assert.equal(row.deliveryFields.projectManagerStaffId, replacement);
  assert.equal(row.deliveryFields.constructionStaffId, source);
  assert.equal(row.deliveryFields.debugProjectList, '资料');
  assert.equal(row.handlerStaffId, source);
  assert.deepEqual(mobileTasks(row, source).map(task => task.id), ['construction']);
  assert.deepEqual(mobileTasks(row, replacement).map(task => task.id), ['debugging']);
  await assert.rejects(service.internal(id, { revision: 0, staffId: replacement }, 'source', false), { status: 409 });
  assert.deepEqual(messages.map(message => [message.type, message.receiver]), [['user_id', 'lark-replacement']]);
  assertCardEntry(messages[0], '查看执行工单', executionUrl);
  await notifications.queueResend(id, 'manager');
  assertCardEntry(messages[1], '查看执行工单', executionUrl);
  assert.notEqual(messages[0].uuid, messages[1].uuid);
});

test('外部转派群卡待办、成员授权、成功回填和重放拦截', async () => {
  const { data, service, messages } = fixture();
  const result = await service.requestExternal(id, { revision: 0 }, 'source', false);
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, source);
  const same = await service.requestExternal(id, { revision: 0 }, 'source', false);
  assert.equal(same.requestId, result.requestId);
  assert.deepEqual(messages.map(message => [message.type, message.receiver]), [['chat_id', chatId]]);
  assertCardEntry(messages[0], '办理外部转派', deliveryBase + '/debugging-transfer/' + id + '/' + result.requestId);
  await assert.rejects(service.externalInfo(id, replacement, 'construction-group'), { status: 403 });
  await assert.rejects(service.externalInfo(id, result.requestId, 'source'), { status: 403 });
  await assert.rejects(service.completeExternal(id, result.requestId, { staffId: external }, 'outsider'), { status: 403 });
  const info = await service.externalInfo(id, result.requestId, 'construction-group');
  assert.equal(info.state, 'pending');
  assert.equal(info.ticketNo, 'TEST-TRANSFER');
  assert.equal(info.requestId, result.requestId);
  assert.equal(info.debugRequirement, '线上调试');
  assert.equal(info.debugProjectList, '资料');
  assert.equal(info.serviceAddress, null);
  assert.deepEqual(info.options.map(person => person.id), [external]);
  await service.completeExternal(id, result.requestId, { staffId: external }, 'construction-group');
  const row = data.dly_ticket[0];
  assert.equal(row.handlerStaffId, external);
  assert.equal(row.deliveryFields.debugStaffId, external);
  assert.equal(row.status, 'pending_debugging');
  const completed = await service.externalInfo(id, result.requestId, 'construction-group');
  assert.equal(completed.state, 'completed');
  assert.equal(completed.assigneeName, '外部承接人');
  assert.deepEqual(completed.options, []);
  assert.equal(completed.debugProjectList, null);
  assert.equal(completed.debugRequirement, null);
  assert.equal(completed.serviceAddress, null);
  assertCardEntry(messages[1], '查看执行工单', executionUrl);
  assert.equal(messages[1].receiver, 'lark-external');
  await assert.rejects(service.completeExternal(id, result.requestId, { staffId: external }, 'construction-group'), { status: 409 });
  assert.equal(messages.length, 2);
});

test('调试人已变更但版本号相同，原群卡隐藏待办资料且不能改派', async () => {
  const { data, service, messages } = fixture();
  const row = data.dly_ticket[0];
  row.serviceAddress = '测试地址';
  const { requestId } = await service.requestExternal(id, { revision: 0 }, 'source', false);
  const pending = await service.externalInfo(id, requestId, 'construction-group');
  assert.equal(pending.serviceAddress, '测试地址');
  row.deliveryFields.debugStaffId = replacement;
  const expired = await service.externalInfo(id, requestId, 'construction-group');
  assert.equal(expired.state, 'expired');
  assert.deepEqual(expired.options, []);
  assert.equal(expired.serviceAddress, null);
  assert.equal(expired.debugProjectList, null);
  assert.equal(expired.debugRequirement, null);
  await assert.rejects(service.completeExternal(id, requestId, { staffId: external }, 'construction-group'), { status: 409 });
  assert.equal(row.deliveryFields.debugStaffId, replacement);
  assert.equal(messages.length, 1);
});

test('发送失败可重试同一请求，过期群卡无法覆盖更新的调试人', async () => {
  const { data, service, messages, restoreBot } = fixture({ fail: true });
  const result = await service.requestExternal(id, { revision: 0 }, 'source', false);
  assert.equal((await service.get(id, 'source', false)).externalState, 'failed');
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, source);
  restoreBot();
  const retry = await service.requestExternal(id, { revision: 1 }, 'source', false);
  assert.equal(retry.requestId, result.requestId);
  assert.equal(messages.length, 1);
  await service.internal(id, { revision: 1, staffId: replacement }, 'source', false);
  assert.equal((await service.externalInfo(id, result.requestId, 'construction-group')).state, 'expired');
  await assert.rejects(service.completeExternal(id, result.requestId, { staffId: external }, 'construction-group'), { status: 409 });
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, replacement);
});

test('外部人员无飞书时保留执行链接交接，未发送个人通知或账号兜底卡', async () => {
  const { service, messages, data } = fixture({ externalBound: false });
  const { requestId } = await service.requestExternal(id, { revision: 0 }, 'source', false);
  const result = await service.completeExternal(id, requestId, { staffId: external }, 'construction-group');
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, external);
  assert.match(result.executionUrl, new RegExp(id));
  assert.equal(messages.length, 1);
});

test('外派选项和派单联系人共用A1准入/A5启用及服务商归属规则', async () => {
  const state = fixture();
  state.providers.get = async () => ({});
  assert.deepEqual((await state.providers.providerOptions(id, 'construction-group', [])).items,
    [{ id: externalProvider, name: '已准入服务商' }]);
  assert.deepEqual((await state.providers.providerStaffOptions(id, externalProvider, 'construction-group', [])).items,
    [{ id: external, name: '外部承接人' }]);
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options,
    [{ id: external, name: '外部承接人' }]);
  assert(state.reads.some(read => read.key === 'providerArchive' && read.fields.includes('准入状态') && read.fields.includes('服务商ID')));
  assert(state.reads.some(read => read.key === 'providerContacts' && read.fields.includes('角色状态')));
  state.directory.providers[0].fields['准入状态'] = '待审批';
  assert.deepEqual((await state.providers.providerOptions(id, 'construction-group', [])).items, []);
  await assert.rejects(state.providers.providerStaffOptions(id, externalProvider, 'construction-group', []), /未通过准入或已移除/);
  assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options, []);
});

test('选项展示后准入撤销、联系人停用/移除或更换归属，提交实时复查并保持原工单和待办', async () => {
  const changes = [
    state => { state.directory.providers[0].fields['准入状态'] = '待审批'; },
    state => { state.directory.providers = []; },
    state => { state.directory.contacts[0].fields['角色状态'] = '停用'; },
    state => { state.directory.contacts = []; },
    state => { state.directory.contacts[0].record_id = 'recDifferentContactWithSameName'; },
    state => {
      state.directory.providers.push({ record_id: 'recOther', fields: { '服务商名称': '其他准入服务商', '服务商ID': 'other-provider', '准入状态': '通过' } });
      state.directory.contacts[0].fields['服务商ID'] = 'other-provider';
    },
    state => { state.data.dly_staff.find(person => person.id === external).providerId = 'outdated-local-provider'; },
  ];
  for (const change of changes) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options.map(person => person.id), [external]);
    change(state);
    const before = structuredClone(state.data);
    await assert.rejects(state.service.completeExternal(id, requestId, { staffId: external }, 'construction-group'), /已准入服务商的启用联系人|归属已变化/);
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
    assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options, []);
  }
});

test('外部资料读取失败必须报错，不回退本地active缓存或部分提交', async () => {
  for (const failKey of ['providerArchive', 'providerContacts']) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    state.directory.failKey = failKey;
    const before = structuredClone(state.data);
    await assert.rejects(state.service.externalInfo(id, requestId, 'construction-group'), { status: 503 });
    await assert.rejects(state.service.completeExternal(id, requestId, { staffId: external }, 'construction-group'), { status: 503 });
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
  }
});

test('读取完整联系人分页，分页异常或服务商标识冲突拒绝而不伪装成功空列表', async () => {
  const state = fixture();
  const read = state.base.search;
  state.base.search = async (key, fields, filter, cursor) => {
    if (key !== 'providerContacts') return read(key, fields, filter, cursor);
    return cursor === 'next-page'
      ? { items: structuredClone(state.directory.contacts), has_more: false }
      : { items: [{ record_id: 'recDisabled', fields: { '姓名': '停用人员', '服务商ID': 'provider-approved', '角色状态': '停用' } }],
        has_more: true, page_token: 'next-page' };
  };
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options.map(person => person.id), [external]);
  state.base.search = async (key, fields, filter, cursor) => key === 'providerContacts'
    ? { items: [], has_more: true } : read(key, fields, filter, cursor);
  await assert.rejects(state.service.externalInfo(id, requestId, 'construction-group'), /分页异常/);
  state.base.search = read;
  state.directory.providers.push({ ...structuredClone(state.directory.providers[0]), record_id: 'recDuplicate' });
  await assert.rejects(state.service.completeExternal(id, requestId, { staffId: external }, 'construction-group'), /服务商标识重复/);
  assert.equal(state.data.dly_ticket[0].deliveryFields.debugStaffId, source);
  assert.equal(state.messages.length, 1);
});

test('联系人实时校验后待办CAS失败仍回滚办理人、版本、日志和新通知', async () => {
  const state = fixture();
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  const before = structuredClone(state.data);
  state.notifications.completeExternalTransfer = async () => [];
  await assert.rejects(state.service.completeExternal(id, requestId, { staffId: external }, 'construction-group'), /转派待办已变更/);
  assert.deepEqual(state.data, before);
  assert.equal(state.messages.length, 1);
});
