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
const { ProviderContactDirectoryService } = require('../dist/server/modules/delivery/provider-contact-directory.service');
const { DeliveryDirectoryService } = require('../dist/server/modules/delivery/directory.service');
const { ServiceUnavailableException } = require('@nestjs/common');
const { DEBUG_BRIEFING_FILES, CONSTRUCTION_BRIEFING_FILES } = require('../dist/server/modules/delivery/briefing-files.config');
const selectedBriefing = DEBUG_BRIEFING_FILES[1];
const completeInput = (changes = {}) => ({ staffId: external, revision: 1, debugProjectListId: selectedBriefing.id, ...changes });

const directoryId = (kind, value) => {
  const hash = createHash('sha256').update('delivery:' + kind + ':' + value).digest('hex');
  return hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) + '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
};

const id = '11111111-1111-4111-8111-111111111111';
const source = '22222222-2222-4222-8222-222222222222';
const replacement = '33333333-3333-4333-8333-333333333333';
const external = directoryId('staff', 'recExternal');
const externalProvider = directoryId('providers', 'provider-approved');
const externalUser = '1879439246345450';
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
        operatorInfo: '运营方/管理方', subsystemIds: ['base:recFixture'],
      },
    }],
    dly_staff: [
      { id: source, name: '原调试人', status: 'active', staffType: 'internal_engineer', platformUserId: 'source' },
      { id: replacement, name: '新调试人', status: 'active', staffType: 'grid_staff', platformUserId: 'replacement' },
      { id: external, name: '外部承接人', status: 'active', staffType: 'provider_engineer', providerId: externalProvider, platformUserId: externalBound ? externalUser : null },
    ],
    dly_service_provider: [],
    dly_service_subsystem: [],
    dly_service_project: [],
    dly_contract: [],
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
      query.limit = () => query;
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
        for (const value of Array.isArray(values) ? values : [values]) {
          const current = rows.find(row => value.paramKey ? row.paramKey === value.paramKey : value.id && row.id === value.id);
          if (current) {
            if (patch) Object.assign(current, Object.fromEntries(Object.entries(patch).map(([key, entry]) => {
              if (entry?.getSQL) {
                const excluded = /^excluded\."([^"]+)"$/.exec(dialect.sqlToQuery(entry).sql);
                if (!excluded) throw new Error('Unsupported fixture SQL patch');
                return [key, value[camel(excluded[1])]];
              }
              return [key, entry];
            })));
          } else rows.push({ id: String(++sequence), ...structuredClone(value) });
        }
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
      assert(uuid.length <= 50, '飞书通知uuid不得超过50字符');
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
    contacts: [{ record_id: 'recExternal', fields: { '姓名': '外部承接人', '服务商ID': 'provider-approved', '角色状态': '启用',
      ...(externalBound ? { '飞书用户ID': externalUser } : {}) } }],
    staff: [{ record_id: 'recExternal', fields: { '姓名': '外部承接人', '状态': '在岗',
      '妙搭用户ID': externalUser, '人员类型': '外部', '所属服务商': ['provider-approved'] } }],
    failKey: null,
  };
  const reads = [];
  const base = { search: async (key, fields, _filter, cursor) => {
    reads.push({ key, fields, cursor });
    if (key === directory.failKey) throw new ServiceUnavailableException('交付基础资料读取失败');
    return { items: structuredClone(key === 'providerArchive' ? directory.providers : key === 'staff' ? directory.staff : directory.contacts), has_more: false };
  } };
  const providers = new ProviderAssignmentService(
    db, base, bot, auth, {}, notifications, {}, {}, new DeliveryDirectoryService(base, db),
    undefined, new ProviderContactDirectoryService(db, base),
  );
  const service = new DebuggingTransferService(db, support, debugging, notifications, bot, auth, providers);
  return { data, db, bot, auth, support, debugging, service, messages, notifications, directory, reads, base, providers, restoreBot: () => { fail = false; } };
}

// Importing this fixture does not register tests.
module.exports = { fixture, id, source, replacement, external, externalProvider, externalUser, chatId, deliveryBase, executionUrl,
  selectedBriefing, completeInput, DEBUG_BRIEFING_FILES, CONSTRUCTION_BRIEFING_FILES, assertCardEntry };

if (require.main === module) {
test('内部主调试人原单改派，兼任施工仍保留，按新人员发送一次个人通知并可显式补发', async () => {
  const { data, service, messages, notifications } = fixture({ construction: true });
  const info = await service.get(id, 'source', false);
  assert.equal(info.canTransfer, true);
  assert.deepEqual(info.internalOptions.map(person => person.id), [source, replacement]);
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
  assert.match(messages[0].card.elements[0].text.content, /外部调试服务商和调试交底资料/);
  assertCardEntry(messages[0], '办理外部转派', deliveryBase + '/debugging-transfer/' + id + '/' + result.requestId);
  await assert.rejects(service.externalInfo(id, replacement, 'construction-group'), { status: 403 });
  await assert.rejects(service.externalInfo(id, result.requestId, 'source'), { status: 403 });
  await assert.rejects(service.completeExternal(id, result.requestId, completeInput(), 'outsider'), { status: 403 });
  const info = await service.externalInfo(id, result.requestId, 'construction-group');
  assert.equal(info.state, 'pending');
  assert.equal(info.ticketNo, 'TEST-TRANSFER');
  assert.equal(info.requestId, result.requestId);
  assert.equal(info.debugRequirement, '需调试');
  assert.equal(info.debugProjectList, '资料');
  assert.equal(info.serviceAddress, null);
  assert.deepEqual(info.options.map(person => person.id), [external]);
  await service.completeExternal(id, result.requestId, completeInput(), 'construction-group');
  const row = data.dly_ticket[0];
  assert.equal(row.handlerStaffId, external);
  assert.equal(row.deliveryFields.debugStaffId, external);
  assert.equal(row.status, 'pending_debugging');
  const completed = await service.externalInfo(id, result.requestId, 'construction-group');
  assert.equal(completed.state, 'completed');
  assert.equal(completed.assigneeName, '外部承接人');
  assert.deepEqual(completed.options, []);
  assert.equal(completed.debugProjectList, selectedBriefing.name);
  assert.equal(completed.debugProjectListUrl, selectedBriefing.url);
  assert.equal(completed.debugRequirement, null);
  assert.equal(completed.serviceAddress, null);
  assertCardEntry(messages[1], '查看执行工单', executionUrl);
  assert.equal(messages[1].receiver, 'lark-' + externalUser);
  await assert.rejects(service.completeExternal(id, result.requestId, completeInput(), 'construction-group'), { status: 409 });
  assert.equal(messages.length, 2);
});

test('内部及外部转派允许继续派给当前人员，并按所选人员重新推送', async () => {
  const { data, service, messages } = fixture({ construction: true });
  await service.internal(id, { revision: 0, staffId: source }, 'source', false);
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, source);
  assert.deepEqual(messages.map(message => message.receiver), ['lark-source']);
  const externalCase = fixture({ construction: true });
  externalCase.data.dly_ticket[0].deliveryFields.debugStaffId = external;
  const { requestId } = await externalCase.service.requestExternal(id, { revision: 0 }, 'source', false);
  const info = await externalCase.service.externalInfo(id, requestId, 'construction-group');
  assert.ok(info.options.some(person => person.id === external));
  await externalCase.service.completeExternal(id, requestId, completeInput(), 'construction-group');
  assert.equal(externalCase.data.dly_ticket[0].deliveryFields.debugStaffId, external);
  assert.equal(externalCase.messages.at(-1).receiver, 'lark-' + externalUser);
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
  await assert.rejects(service.completeExternal(id, requestId, completeInput(), 'construction-group'), { status: 409 });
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
  await assert.rejects(service.completeExternal(id, result.requestId, completeInput(), 'construction-group'), { status: 409 });
  assert.equal(data.dly_ticket[0].deliveryFields.debugStaffId, replacement);
});

test('外部人员无飞书时保留执行链接交接，未发送个人通知或账号兜底卡', async () => {
  const { service, messages, data } = fixture({ externalBound: false });
  const { requestId } = await service.requestExternal(id, { revision: 0 }, 'source', false);
  const result = await service.completeExternal(id, requestId, completeInput(), 'construction-group');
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

test('选项展示后准入撤销、联系人停用/移除实时复查；正式账号停用按启用联系人可用', async () => {
  const changes = [
    state => { state.directory.providers[0].fields['准入状态'] = '待审批'; },
    state => { state.directory.providers = []; },
    state => { state.directory.contacts[0].fields['角色状态'] = '停用'; },
    state => { state.directory.contacts = []; },
  ];
  for (const change of changes) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options.map(person => person.id), [external]);
    change(state);
    const before = structuredClone(state.data);
    await assert.rejects(state.service.completeExternal(id, requestId, completeInput(), 'construction-group'), /已准入服务商的启用联系人|停用/);
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
    assert.deepEqual((await state.service.externalInfo(id, requestId, 'construction-group')).options, []);
  }

  const inactiveAccount = fixture();
  const inactiveRequest = await inactiveAccount.service.requestExternal(id, { revision: 0 }, 'source', false);
  inactiveAccount.directory.staff[0].fields['状态'] = '离岗';
  await inactiveAccount.service.completeExternal(id, inactiveRequest.requestId, completeInput(), 'construction-group');
  assert.equal(inactiveAccount.data.dly_ticket[0].deliveryFields.debugStaffId, external);
  assert.equal(inactiveAccount.data.dly_ticket[0].handlerStaffId, external);
  assert.equal(inactiveAccount.data.dly_staff.find(person => person.id === external).status, 'active');
});

test('外部资料读取失败必须报错，不回退本地active缓存或部分提交', async () => {
  for (const failKey of ['providerArchive', 'providerContacts']) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    state.directory.failKey = failKey;
    const before = structuredClone(state.data);
    await assert.rejects(state.service.externalInfo(id, requestId, 'construction-group'), { status: 503 });
    await assert.rejects(state.service.completeExternal(id, requestId, completeInput(), 'construction-group'), { status: 503 });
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
  await assert.rejects(state.service.completeExternal(id, requestId, completeInput(), 'construction-group'), /服务商标识重复/);
  assert.equal(state.data.dly_ticket[0].deliveryFields.debugStaffId, source);
  assert.equal(state.messages.length, 1);
});

test('联系人实时校验后待办CAS失败仍回滚办理人、版本、日志和新通知', async () => {
  const state = fixture();
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  const before = structuredClone(state.data);
  state.notifications.completeExternalTransfer = async () => [];
  await assert.rejects(state.service.completeExternal(id, requestId, completeInput(), 'construction-group'), /转派待办已变更/);
  assert.deepEqual(state.data, before);
  assert.equal(state.messages.length, 1);
});

test('仅正式调试目录可选，有效资料预填，历史文本或同名伪链接必须重选', async () => {
  for (const fields of [
    { debugProjectList: selectedBriefing.name, debugProjectListUrl: selectedBriefing.url },
    { debugProjectList: selectedBriefing.name, debugProjectListUrl: '' },
    { debugProjectList: '旧文件.pdf', debugProjectListUrl: 'https://example.invalid/old.pdf' },
    { debugProjectList: selectedBriefing.name, debugProjectListUrl: 'https://example.invalid/fake.pdf' },
  ]) {
    const state = fixture();
    Object.assign(state.data.dly_ticket[0].deliveryFields, fields);
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    const doc = await state.service.externalInfo(id, requestId, 'construction-group');
    assert.deepEqual(doc.projectListOptions, DEBUG_BRIEFING_FILES);
    assert.equal(doc.revision, 1);
    assert.equal(doc.debugProjectList, fields.debugProjectList);
    assert.equal(doc.debugProjectListUrl, fields.debugProjectListUrl || null);
    const valid = fields.debugProjectList === selectedBriefing.name &&
      (!fields.debugProjectListUrl || fields.debugProjectListUrl === selectedBriefing.url);
    assert.equal(doc.selectedDebugProjectListId, valid ? selectedBriefing.id : null);
    assert.equal(doc.briefingReselectRequired, !valid);
  }
});

test('缺人缺资料、施工目录混入、任意文本及客户端URL注入不产生部分写入', async () => {
  const state = fixture();
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  const inputs = [
    { staffId: external, revision: 1 },
    { revision: 1, debugProjectListId: selectedBriefing.id },
    completeInput({ debugProjectListId: '' }),
    completeInput({ debugProjectListId: CONSTRUCTION_BRIEFING_FILES[0].id }),
    completeInput({ debugProjectListId: '任意文本.pdf' }),
    completeInput({ debugProjectListId: selectedBriefing.url }),
    completeInput({ debugProjectListUrl: 'https://example.invalid/injected.pdf' }),
    completeInput({ url: selectedBriefing.url }),
    completeInput({ debugProjectList: selectedBriefing.name }),
  ];
  for (const input of inputs) {
    const before = structuredClone(state.data);
    await assert.rejects(state.service.completeExternal(id, requestId, input, 'construction-group'), { status: 400 });
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
  }
});

test('旧revision、工单版本冲突与终态阻断，保持资料人员待办和通知不变', async () => {
  for (const change of ['input', 'ticket', 'status']) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    if (change === 'ticket') state.data.dly_ticket[0].deliveryRevision++;
    if (change === 'status') state.data.dly_ticket[0].status = 'completed';
    const before = structuredClone(state.data);
    await assert.rejects(state.service.completeExternal(id, requestId,
      completeInput(change === 'input' ? { revision: 0 } : {}), 'construction-group'), { status: 409 });
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
  }
});

test('同次事务保存角色、可信资料、版本、日志、待办快照和个人outbox，后续工单不改完成历史', async () => {
  const state = fixture();
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  const originalDeliver = state.notifications.deliver.bind(state.notifications);
  state.notifications.deliver = async () => {}; // Inspect committed outbox before real notification delivery.
  const result = await state.service.completeExternal(id, requestId, completeInput(), 'construction-group');
  const row = state.data.dly_ticket[0];
  assert.equal(row.deliveryFields.debugStaffId, external);
  assert.equal(row.handlerStaffId, external);
  assert.equal(row.deliveryFields.debugProjectList, selectedBriefing.name);
  assert.equal(row.deliveryFields.debugProjectListUrl, selectedBriefing.url);
  assert.equal(row.deliveryFields.projectManagerStaffId, replacement);
  assert.equal(row.deliveryRevision, 2);
  assert.deepEqual(mobileTasks(row, source), []);
  assert.deepEqual(mobileTasks(row, external).map(task => task.id), ['debugging']);
  const jobs = state.data.dly_sys_param.filter(item => item.paramKey.startsWith('delivery-debug-notification:'))
    .map(item => JSON.parse(item.paramValue));
  const completed = jobs.find(job => job.kind === 'external-transfer');
  assert.equal(completed.state, 'completed');
  assert.deepEqual(completed.transfer.briefing, {
    debugProjectList: selectedBriefing.name, debugProjectListUrl: selectedBriefing.url,
  });
  const personal = jobs.find(job => job.kind === 'reassign');
  assert.equal(personal.state, 'pending');
  assert.equal(personal.staffId, external);
  assert.equal(personal.operator, 'construction-group');
  assert.match(state.data.dly_ticket_log.find(log => log.action === 'debugging_external_transfer_completed').content,
    new RegExp(selectedBriefing.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.equal(result.debugProjectListUrl, selectedBriefing.url);
  await originalDeliver(id);
  assert.equal(state.messages.length, 2);
  assertCardEntry(state.messages[1], '查看执行工单', executionUrl);
  row.deliveryFields.debugProjectList = DEBUG_BRIEFING_FILES[2].name;
  row.deliveryFields.debugProjectListUrl = DEBUG_BRIEFING_FILES[2].url;
  row.deliveryFields.debugStaffId = replacement;
  row.deliveryRevision++;
  const reopened = await state.service.externalInfo(id, requestId, 'construction-group');
  assert.equal(reopened.state, 'completed');
  assert.equal(reopened.assigneeName, '外部承接人');
  assert.equal(reopened.debugProjectList, selectedBriefing.name);
  assert.equal(reopened.debugProjectListUrl, selectedBriefing.url);
  assert.deepEqual(reopened.projectListOptions, []);
});

test('写入中途异常或工单CAS失败回滚人员、资料、角色、版本、日志和outbox', async () => {
  for (const failure of ['log', 'outbox', 'ticket-cas']) {
    const state = fixture();
    const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
    const before = structuredClone(state.data);
    if (failure === 'outbox') state.notifications.enqueueTransfer = async () => { throw new Error('outbox insert failed'); };
    if (failure === 'log') {
      const original = state.db.insert;
      state.db.insert = table => {
        if (getTableName(table) === 'dly_ticket_log') throw new Error('log insert failed');
        return original(table);
      };
    }
    if (failure === 'ticket-cas') {
      const original = state.db.update;
      state.db.update = table => getTableName(table) === 'dly_ticket'
        ? { set: () => ({ where: () => ({ returning: async () => [] }) }) }
        : original(table);
    }
    await assert.rejects(state.service.completeExternal(id, requestId, completeInput(), 'construction-group'),
      failure === 'ticket-cas' ? { status: 409 } : /insert failed/);
    assert.deepEqual(state.data, before);
    assert.equal(state.messages.length, 1);
  }
});

test('旧完成待办无资料快照时不从当前工单猜填', async () => {
  const state = fixture();
  const { requestId } = await state.service.requestExternal(id, { revision: 0 }, 'source', false);
  const current = await state.notifications.getExternalTransfer(id);
  const job = { ...current.job, state: 'completed', transfer: { ...current.transfer, assigneeName: '历史承接人' } };
  state.data.dly_sys_param.find(item => item.id === current.record.id).paramValue = JSON.stringify(job);
  const doc = await state.service.externalInfo(id, requestId, 'construction-group');
  assert.equal(doc.state, 'completed');
  assert.equal(doc.debugProjectList, null);
  assert.equal(doc.debugProjectListUrl, null);
});

test('三字段未齐时补发和旧执行卡都改为准备提醒且不暴露执行链接', async () => {
  const state = fixture();
  state.data.dly_ticket[0].deliveryFields.operatorInfo = '';
  assert.equal(await state.notifications.queueResend(id, 'manager'), 'preparation');
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].receiver, 'lark-replacement');
  assert.equal(state.messages[0].type, 'user_id');
  assert.match(state.messages[0].card.elements[0].text.content, /缺少：运营方\/管理方/);
  assertCardEntry(state.messages[0], '继续关联', 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/associate/' + id);
  await state.notifications.queueResend(id, 'manager');
  assert.equal(state.messages.length, 1);

  const identity = fixture();
  identity.data.dly_ticket[0].deliveryFields.operatorInfo = '';
  identity.data.dly_staff.find(person => person.id === source).platformUserId = null;
  await identity.notifications.enqueue(identity.db, id, source, 'manager');
  await identity.notifications.deliver(id);
  assert.equal(identity.messages.length, 1);
  assert.equal(identity.messages[0].type, 'user_id');
  assert.equal(identity.messages[0].receiver, 'lark-replacement');
  assert.match(identity.messages[0].card.elements[0].text.content, /缺少：运营方\/管理方/);
  assert.equal(JSON.stringify(identity.messages).includes(executionUrl), false);
  const jobs = identity.data.dly_sys_param.filter(item => item.paramKey.includes(id)).map(item => JSON.parse(item.paramValue));
  const preparation = jobs.find(job => job.kind === 'debug-info' && job.state === 'sent');
  assert.equal(preparation.staffId, replacement);
});

test('调试准备卡片只发给项目负责人，准备补齐后向调试服务商推送执行工单', async () => {
  const state = fixture({ construction: true });
  const row = state.data.dly_ticket[0];
  row.deliveryFields.debugStaffId = source;
  row.deliveryFields.operatorInfo = '';
  row.deliveryFields.subsystemIds = [];
  await state.service.internal(id, { revision: 0, staffId: source }, 'source', false);
  assert.equal(state.messages.length, 1);
  assert.equal(state.messages[0].receiver, 'lark-replacement');
  assert.equal(state.messages[0].card.header.title.content, '交付工单：请补齐调试准备信息');
  assertCardEntry(state.messages[0], '继续关联', 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/associate/' + id);

  row.deliveryFields.operatorInfo = '运营方/管理方';
  row.deliveryFields.subsystemIds = ['base:recFixture'];
  row.deliveryRevision++;
  assert.equal(await state.notifications.notifyExecutionReady(id, 'replacement'), true);
  const execution = state.messages.at(-1);
  assert.equal(execution.receiver, 'lark-source');
  assert.equal(execution.type, 'user_id');
  assert.equal(execution.card.header.title.content, '交付工单：您有新的调试任务');
  assertCardEntry(execution, '查看执行工单', executionUrl);
  assert.equal(state.messages.length, 2);
});

test('三字段未齐的外部回填成功但不返回执行链接，齐备路径仍返回', async () => {
  const incomplete = fixture();
  incomplete.data.dly_ticket[0].deliveryFields.operatorInfo = '';
  const request = await incomplete.service.requestExternal(id, { revision:0 }, 'source', false);
  const result = await incomplete.service.completeExternal(id, request.requestId, completeInput(), 'construction-group');
  assert.equal(result.preparationRequired, true);
  assert.equal(result.executionUrl, undefined);
  const completed = await incomplete.service.externalInfo(id, request.requestId, 'construction-group');
  assert.equal(completed.executionUrl, undefined);
  assert.equal(completed.preparationRequired, true);
  assert.equal(JSON.stringify(incomplete.messages).includes(executionUrl), false);
  assert.equal(incomplete.messages.at(-1).receiver, 'lark-replacement');
  assertCardEntry(incomplete.messages.at(-1), '继续关联', 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/associate/' + id);

  const complete = fixture();
  const completeRequest = await complete.service.requestExternal(id, { revision:0 }, 'source', false);
  const completeResult = await complete.service.completeExternal(id, completeRequest.requestId, completeInput(), 'construction-group');
  assert.equal(completeResult.executionUrl, executionUrl);
  assertCardEntry(complete.messages.at(-1), '查看执行工单', executionUrl);
});

}

