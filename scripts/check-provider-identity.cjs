const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const tables = Object.fromEntries(['staff', 'ticket', 'sysParam', 'ticketLog', 'serviceProvider'].map(name =>
  [name, new Proxy({table: name}, {get: (target, key) => key in target ? target[key] : {table: name, key}})]));
const decorate = () => () => {};
class BusinessError extends Error {}
const sql = (strings, ...values) => ({strings, values});
sql.identifier = name => name;
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = new Module(file, module);
  cache.set(file, loaded);
  loaded.paths = Module._nodeModulePaths(root);
  const native = loaded.require.bind(loaded);
  loaded.require = id => {
    if (id === '@nestjs/common') return {
      Injectable: decorate, Inject: decorate, Optional: decorate,
      BadRequestException: BusinessError, ForbiddenException: BusinessError,
      ConflictException: BusinessError, ServiceUnavailableException: BusinessError,
    };
    if (id === '@lark-apaas/fullstack-nestjs-core') return {};
    if (id === 'drizzle-orm') return {
      sql, eq: (column, value) => ({kind: 'eq', column, value}),
      and: (...parts) => ({kind: 'and', parts}),
      inArray: (column, values) => ({kind: 'in', column, values}),
    };
    if (id.endsWith('/database/schema')) return tables;
    if (id.endsWith('/debug-task-notification.service')) return {debugExecutionUrl: id => '/delivery/m/work/' + id + '?category=debugging'};
    if (id.startsWith('@shared/')) return load(root + '/shared/' + id.slice(8) + '.ts');
    if (id.startsWith('.')) {
      const next = path.resolve(path.dirname(file), id) + '.ts';
      if (next.includes(path.sep + 'shared' + path.sep) ||
          ['base-value.ts', 'directory.service.ts', 'briefing-files.config.ts', 'provider-assignment-group.ts', 'mobile-work.info.ts', 'provider-contact-directory.service.ts'].includes(path.basename(next)))
        return load(next);
      return {};
    }
    return native(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true},
  }).outputText, file);
  return loaded.exports;
}
const {ProviderAssignmentService} = load(root + '/server/modules/delivery/provider-assignment.service.ts');
const {ProviderContactDirectoryService} = load(root + '/server/modules/delivery/provider-contact-directory.service.ts');
const {DeliveryDirectoryService} = load(root + '/server/modules/delivery/directory.service.ts');
const {DebuggingTransferService} = load(root + '/server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts');
const {BRIEFING_FILES, CONSTRUCTION_BRIEFING_FILES, DEBUG_BRIEFING_FILES} = load(root + '/server/modules/delivery/briefing-files.config.ts');
const uuid = (kind, record) => {
  const hash = createHash('sha256').update('delivery:' + kind + ':' + record).digest('hex');
  return hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) + '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
};
const userId = '1879439246345450';
const aliasId = uuid('staff', 'recContactOne');
const canonicalId = uuid('staff', 'recFormalOne');
const providerId = uuid('providers', 'PRO-1');
const debugFile = {id: 'fixture-debug.pdf', name: '调试交底资料.pdf', url: 'https://example.invalid/debug.pdf'};
function fixture() {
  const source = {
    providerArchive: [{record_id: 'recProvider', fields: {'服务商ID': 'PRO-1', '服务商名称': '隔离服务商', '准入状态': '通过'}}],
    providerContacts: [{record_id: 'recContactOne', fields: {'姓名': '来源同名', '服务商ID': 'PRO-1', '角色状态': '启用', '飞书用户ID': userId}}],
    staff: [{record_id: 'recFormalOne', fields: {'姓名': '正式人员', '状态': '在岗', '妙搭用户ID': userId, '人员类型': '内部', '电话': 'test'}}],
  };
  const data = {
    staff: [{id: aliasId, name: '旧来源人员', status: 'active', platformUserId: null}],
    serviceProvider: [], ticketLog: [],
    ticket: [{id: 'order', ticketType: 'delivery', needConstruction: true, projectId: 'project',
      currentNode: 'construction', status: 'pending_dispatch', deliveryRevision: 1, dispatchMode: 'onsite', deliveryFields: {}}],
    sysParam: [{id: 'job', paramKey: 'delivery-provider-assignment:order', paramValue: JSON.stringify({state: 'pending', target: 'group', chatId: 'oc_isolated', card: 'sent'})}],
  };
  const matches = (row, condition) => !condition ? true :
    condition.kind === 'eq' ? row[condition.column.key] === condition.value :
    condition.kind === 'in' ? condition.values.includes(row[condition.column.key]) :
    condition.kind === 'and' ? condition.parts.every(part => matches(row, part)) : true;
  const db = {
    select: selection => ({from: table => {
      let condition;
      const result = () => data[table.table].filter(row => matches(row, condition))
        .map(row => selection ? Object.fromEntries(Object.entries(selection).map(([key, column]) => [key, row[column.key]])) : structuredClone(row));
      const query = {where: next => {condition = next; return query;}, for: () => query,
        then: (ok, bad) => Promise.resolve(result()).then(ok, bad)};
      return query;
    }}),
    insert: table => ({values: values => {
      const write = mode => {
        for (const value of Array.isArray(values) ? values : [values]) {
          const existing = data[table.table].find(row => value.id ? row.id === value.id : value.paramKey ? row.paramKey === value.paramKey : false);
          if (existing) {if (mode === 'update') Object.assign(existing, structuredClone(value));}
          else data[table.table].push({id: 'generated-' + data[table.table].length, ...structuredClone(value)});
        }
      };
      return {onConflictDoNothing: async () => write('ignore'),
        onConflictDoUpdate: async () => write('update'),
        then: (ok, bad) => {write(); return Promise.resolve().then(ok, bad);}};
    }}),
    update: table => ({set: patch => ({where: condition => {
      const write = () => {
        data[table.table].filter(row => matches(row, condition)).forEach(row => Object.assign(row, structuredClone(patch)));
        return data[table.table].filter(row => matches(row, condition)).map(row => ({id: row.id}));
      };
      return {returning: async () => write(), then: (ok, bad) => Promise.resolve(write()).then(ok, bad)};
    }})}),
    transaction: async callback => {
      const before = structuredClone(data);
      try {return await callback(db);}
      catch (error) {for (const key of Object.keys(data)) data[key] = before[key]; throw error;}
    },
  };
  const reads = [];
  const base = {search: async (key, fields, filter, cursor) => {
    reads.push({key, fields, cursor});
    if (base.fail) throw new Error('source unavailable');
    return {items: structuredClone(source[key]), has_more: false};
  }};
  const notifications = [];
  const auth = {getBatchLarkUserIds: async ids => auth.fail ? [] : ids.map(id => 'resolved-' + id)};
  const service = new ProviderAssignmentService(db, base, {}, auth,
    {resolveManager: async () => ({staffId: canonicalId, gridId: 'grid'})},
    {enqueue: async (...args) => notifications.push(args.slice(1)), deliver: async () => {}},
    {}, new DeliveryDirectoryService(base, db),
    undefined, undefined, new ProviderContactDirectoryService(db, base));
  service.briefingFiles = purpose => purpose === 'debugging' ? [debugFile] : CONSTRUCTION_BRIEFING_FILES;
  service.member = async () => true;
  service.refreshCard = async () => {};
  const input = {constructionProviderId: providerId, debugProviderId: providerId,
    constructionStaffId: aliasId, debugStaffId: aliasId, revision: 1,
    constructionChecklistUrl: 'https://example.invalid/checklist',
    constructionProjectList: CONSTRUCTION_BRIEFING_FILES[0].name,
    debugProjectList: debugFile.name};
  const external = {job: {state: 'sent'}, transfer: {requestId: 'request', revision: 1,
    sourceStaffId: uuid('staff', 'recPrevious'), chatId: 'oc_isolated'}};
  const transferNotifications = {
    getExternalTransfer: async () => structuredClone(external),
    completeExternalTransfer: async () => {external.job.state = 'completed'; return [{id: 'outbox'}];},
    enqueueTransfer: async (...args) => notifications.push(args.slice(1)),
    deliver: async () => {},
  };
  const bot = {groupMember: async () => !bot.denied};
  const transfer = new DebuggingTransferService(db,
    {getTicketOrThrow: async () => structuredClone(data.ticket[0])}, {}, transferNotifications, bot, auth, service);
  return {source, data, base, service, auth, reads, notifications, input, transfer, external, bot,
    complete: changes => service.complete('order', {...input, ...changes}, 'operator')};
}
let checks = 0;
async function check(name, run) {await run(); checks++; console.log('PASS ' + name);}
(async () => {
  await check('A5 explicit account yields canonical option and accepts legacy alias', async () => {
    const test = fixture();
    const [person] = await test.service.eligibleExternalStaff();
    assert.equal(person.id, canonicalId);
    assert.equal(person.sourceStaffId, aliasId);
    assert.equal(person.name, '正式人员');
    assert.equal((await test.service.resolveExternalStaff(aliasId)).id, canonicalId);
    await test.complete();
    assert.equal(test.data.ticket[0].deliveryFields.constructionStaffId, canonicalId);
    assert.equal(test.data.ticket[0].deliveryFields.debugStaffId, canonicalId);
    assert.equal(test.data.ticket[0].handlerStaffId, canonicalId);
    assert.equal(test.notifications[0][1], canonicalId);
    assert.equal(test.data.staff.find(row => row.id === canonicalId).platformUserId, userId);
    assert.equal(test.data.staff.find(row => row.id === aliasId).platformUserId, null);
    assert.equal(test.data.staff.filter(row => row.platformUserId === userId).length, 1);
  });
  await check('canonical submitted IDs save the same identity', async () => {
    const test = fixture();
    await test.complete({constructionStaffId: canonicalId, debugStaffId: canonicalId});
    assert.equal(test.data.ticket[0].handlerStaffId, canonicalId);
  });
  await check('completed request reuses original result during source failure', async () => {
    const test = fixture();
    await test.complete();
    const reads = test.reads.length;
    test.base.fail = true;
    await test.complete();
    assert.equal(test.reads.length, reads);
    assert.equal(test.data.ticket[0].deliveryRevision, 2);
    assert.equal(test.notifications.length, 1);
    await assert.rejects(test.complete({constructionStaffId: canonicalId}), /已确认其他服务商/);
  });
  for (const [name, mutate, pattern] of [
    ['missing formal account', test => {test.source.staff = [];}, /尚未关联正式/],
    ['disabled formal account', test => {test.source.staff[0].fields['状态'] = '离岗';}, /已停用/],
    ['duplicate formal account', test => {test.source.staff.push({...test.source.staff[0], record_id: 'recFormalTwo'});}, /多个正式/],
    ['open ID is not silently treated as platform ID', test => {test.source.providerContacts[0].fields['飞书用户ID'] = 'ou_example';}, /不是有效的妙搭/],
    ['disabled A5 contact despite active local cache', test => {test.source.providerContacts[0].fields['角色状态'] = '停用';}, /不属于已准入/],
    ['provider no longer admitted', test => {test.source.providerArchive[0].fields['准入状态'] = '待审批';}, /不属于已准入/],
    ['unknown selected ID', () => {}, /不属于已准入/],
    ['SDK cannot resolve real identity', test => {test.auth.fail = true;}, /飞书身份无法匹配/],
  ]) await check(name, async () => {
    const test = fixture();
    mutate(test);
    await assert.rejects(test.complete(name === 'unknown selected ID' ? {constructionStaffId: uuid('staff', 'recUnknown')} : {}), pattern);
    assert.equal(test.data.ticket[0].status, 'pending_dispatch');
    assert.equal(test.data.ticketLog.length, 0);
    assert.equal(test.notifications.length, 0);
  });
  await check('same name with a different account never merges', async () => {
    const test = fixture();
    test.source.staff[0].fields['妙搭用户ID'] = '123456';
    test.source.staff[0].fields['姓名'] = '来源同名';
    await assert.rejects(test.complete(), /尚未关联正式/);
  });
  await check('multiple active A5 contacts bound to one account are blocked across provider filters', async () => {
    const test = fixture();
    test.source.providerArchive.push({record_id: 'recProviderTwo', fields: {'服务商ID': 'PRO-2', '服务商名称': '隔离服务商二', '准入状态': '通过'}});
    test.source.providerContacts.push({record_id: 'recContactTwo', fields: {...test.source.providerContacts[0].fields, '服务商ID': 'PRO-2'}});
    const blockedOptions = await test.service.eligibleExternalStaff();
    assert.equal(new Set(blockedOptions.map(option => option.id)).size, blockedOptions.length);
    const [option] = await test.service.eligibleExternalStaff(uuid('providers', 'PRO-1'));
    assert.match(option.unavailableReason, /多个启用服务商联系人/);
    await assert.rejects(test.complete(), /多个服务商联系人|多个启用服务商联系人/);
  });
  await check('unbound external source keeps separate no-account identity without copying another account', async () => {
    const test = fixture();
    test.source.providerContacts[0].fields['飞书用户ID'] = '';
    await test.complete();
    assert.equal(test.data.ticket[0].handlerStaffId, aliasId);
    assert.equal(test.data.staff.find(row => row.id === aliasId).platformUserId, null);
  });
  await check('changed source account is re-read for already materialized A5 row', async () => {
    const test = fixture();
    test.source.providerContacts[0].fields['飞书用户ID'] = '123456';
    await assert.rejects(test.complete(), /尚未关联正式/);
    assert.equal(test.data.ticket[0].status, 'pending_dispatch');
  });
  await check('external transfer options retain formally internal person with trusted A5 qualification', async () => {
    const test = fixture();
    test.data.ticket[0].status = 'pending_debugging';
    test.data.ticket[0].currentNode = 'debugging';
    test.data.ticket[0].deliveryFields.debugStaffId = test.external.transfer.sourceStaffId;
    const document = await test.transfer.externalInfo('order', 'request', 'operator');
    assert.deepEqual(document.options, [{id: canonicalId, name: '正式人员'}]);
    assert.equal(test.data.staff.some(row => row.id === canonicalId), false);
    const result = await test.transfer.completeExternal('order', 'request', {staffId: aliasId, revision: 1, debugProjectListId: DEBUG_BRIEFING_FILES[0].id}, 'operator');
    assert.equal(result.staffId, canonicalId);
    assert.equal(test.data.ticket[0].deliveryFields.debugStaffId, canonicalId);
    assert.equal(test.data.ticket[0].handlerStaffId, canonicalId);
    const person = test.data.staff.find(row => row.id === canonicalId);
    assert.equal(person.staffType, 'internal_engineer');
    assert.equal(person.providerId, null);
    assert.equal(test.notifications[0][1], canonicalId);
  });
  await check('external transfer revalidates source after options and denies nonmember', async () => {
    const test = fixture();
    test.data.ticket[0].status = 'pending_debugging';
    test.data.ticket[0].currentNode = 'debugging';
    test.data.ticket[0].deliveryFields.debugStaffId = test.external.transfer.sourceStaffId;
    await test.transfer.externalInfo('order', 'request', 'operator');
    test.source.providerContacts[0].fields['角色状态'] = '停用';
    await assert.rejects(test.transfer.completeExternal('order', 'request', {staffId: canonicalId, revision: 1, debugProjectListId: DEBUG_BRIEFING_FILES[0].id}, 'operator'), /不属于已准入/);
    assert.equal(test.data.ticket[0].deliveryFields.debugStaffId, test.external.transfer.sourceStaffId);
    test.bot.denied = true;
    await assert.rejects(test.transfer.externalInfo('order', 'request', 'operator'), /仅接收本单转派/);
  });
  await check('same contact in both roles validates both provider scopes', async () => {
    const current = fixture();
    await assert.rejects(current.complete({
      debugProviderId: '99999999-9999-4999-8999-999999999999',
    }), /不属于已准入/);
    assert.equal(current.data.ticket[0].status, 'pending_dispatch');
  });
  console.log('PASS provider identity behavior ' + checks + ' cases');
})().catch(error => {console.error(error); process.exitCode = 1;});

