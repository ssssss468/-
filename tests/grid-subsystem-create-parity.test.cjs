require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { PgDialect } = require('drizzle-orm/pg-core');
const { getTableName } = require('drizzle-orm');
const { createDatabase, createBase } = require('./subsystem-create-store.cjs');
const { GridAssociationCreateService } = require('../server/modules/delivery/grid-association-create.service.ts');
const { SubsystemCreateService } = require('../server/modules/service-center/subsystem-create.service.ts');
const { SubsystemNumberService } = require('../server/modules/service-center/subsystem-number.service.ts');
const { SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, SOLUTION_OPTIONS } = require('../shared/subsystem-management.ts');
const { softwareSystemPhotoCategories } = require('../shared/delivery-source/software-system.ts');

function taskDatabase() {
  const data = { dly_sys_param: [], dly_ticket_log: [], dly_service_project: [{ id: 'sql-project', source: 'target_base:recProject' }] };
  const dialect = new PgDialect();
  const match = (row, predicate) => {
    const query = dialect.sqlToQuery(predicate);
    return [...query.sql.matchAll(/"([^"]+)" = \$(\d+)/g)].every(([, column, position]) =>
      row[column.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase())] === query.params[Number(position) - 1]);
  };
  const database = {
    data,
    select() { return { from(table) { return { where(predicate) {
      const result = () => structuredClone(data[getTableName(table)].filter(row => match(row, predicate)));
      return { limit: async size => result().slice(0, size), then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject) };
    } }; } }; },
    insert(table) { return { values(input) {
      const write = () => {
        const rows = data[getTableName(table)];
        if (input.paramKey && rows.some(row => row.paramKey === input.paramKey)) return;
        rows.push({ ...structuredClone(input), id: 'task-row-' + rows.length });
      };
      return { onConflictDoNothing: async () => write(), then: (resolve, reject) => Promise.resolve().then(write).then(resolve, reject) };
    } }; },
    update(table) { return { set(patch) { return { where(predicate) {
      return { returning: async () => {
        const rows = data[getTableName(table)].filter(row => match(row, predicate));
        rows.forEach(row => Object.assign(row, structuredClone(patch)));
        return rows.map(row => ({ id: row.id }));
      } };
    } }; } }; },
    transaction: async work => work(database),
  };
  return database;
}

function fixture() {
  const base = createBase(), commonDatabase = createDatabase(), database = taskDatabase();
  Object.assign(base.rows.get('recProject').fields, { 所属服务网格: ['recGrid'] });
  base.configured = () => true;
  const settings = { allowed: true, actualExecution: false, actor: 'owner' };
  const row = { id: 'ticket', status: 'pending_construction', currentNode: 'construction', deliveryRevision: 2, projectId: 'sql-project' };
  const association = {
    authorizeGridTask: async (_id, user) => {
      if (!settings.allowed || user !== settings.actor) throw new (require('@nestjs/common').ForbiddenException)('仅本单网格员可办理');
      return { row: structuredClone(row) };
    },
    gridReferences: async () => ['recGrid'],
    assertGridProject: async (_id, _user, _roles, project) => {
      if (!project.fields['所属服务网格'].includes('recGrid'))
        throw new (require('@nestjs/common').ForbiddenException)('跨网格项目');
    },
  };
  const permission = {
    preparationPermission: async () => ({ canEdit: !settings.actualExecution, lockedReason: '已有实际执行资料' }),
    creationContext: async (_id, user) => {
      if (!settings.allowed || user !== settings.actor || row.status === 'completed')
        throw new (require('@nestjs/common').ForbiddenException)('仅本单项目负责人或当前调试人员可创建子系统');
      return { row: structuredClone(row), project: null };
    },
  };
  const common = new SubsystemCreateService(base, new SubsystemNumberService(commonDatabase), commonDatabase);
  const service = new GridAssociationCreateService(database, base, {}, association, permission, common);
  const restart = () => new GridAssociationCreateService(database, base, {}, association, permission,
    new SubsystemCreateService(base, new SubsystemNumberService(commonDatabase), commonDatabase));
  return { service, base, database, commonDatabase, common, row, settings, restart };
}
const body = (requestId = '00000000-0000-4000-8000-000000000018') => ({
  requestId, revision: 2, projectId: 'recProject', name: '本单子系统', softwareSystem: '停车收费系统', parkingSpaceCount: 100, channelCount: 2,
  softwareType: 'ACMS', solution: '', note: '本单准备资料',
});
const creates = env => env.base.calls.filter(call => call.operation === 'create');

test('本人任务创建复用正式流水与软件系统，不需要管理员角色，不推进或隐式关联工单', async () => {
  const env = fixture(), before = structuredClone(env.row);
  const result = await env.service.createSubsystem('ticket', body(), 'owner', []);
  assert.match(result.number, /^SYS-\d{6}-\d{6}$/);
  assert.equal(result.id, 'base:' + result.record.id);
  assert.equal(result.record.values['子系统编号'], result.number);
  assert.equal(result.record.values['软件系统'], '停车收费系统');
  assert.deepEqual(result.record.values['解决方案标签'], []);
  assert.deepEqual(env.row, before);
  assert.equal(env.database.data.dly_ticket_log.length, 1);
  assert.equal(creates(env).length, 1);
  assert.equal(creates(env)[0].fields['子系统名称'], '本单子系统');
  assert(!Object.hasOwn(creates(env)[0].fields, '业务系统名称'));
  assert(!Object.hasOwn(creates(env)[0].fields, '业务系统parkcode'));
  assert(!Object.hasOwn(creates(env)[0].fields, '授权有效期'));
});

test('任务选项固定本单正式项目并与全局共享四类软件、联动类型和六项选填方案', async () => {
  const env = fixture();
  const options = await env.service.options('ticket', 'owner', [], 'subsystem');
  assert.deepEqual(options.projects.map(project => project.id), ['recProject']);
  assert.deepEqual(options.softwareSystems, SOFTWARE_SYSTEM_OPTIONS);
  assert.deepEqual(options.softwareTypes, SOFTWARE_TYPES_BY_SYSTEM);
  assert.deepEqual(options.solutions, SOLUTION_OPTIONS);
  assert.deepEqual(options.solutionOptions, SOLUTION_OPTIONS);
  assert.equal(options.hasMore, false);
});

test('同请求并发和重启重试共用同一编号与记录，仅一次任务审计，不同请求允许同项目同软件多建', async () => {
  const env = fixture();
  const [first, again] = await Promise.all([
    env.service.createSubsystem('ticket', body(), 'owner', []),
    env.service.createSubsystem('ticket', body(), 'owner', []),
  ]);
  assert.equal(first.number, again.number);
  assert.equal(first.id, again.id);
  assert.equal(creates(env).length, 1);
  assert.equal(env.database.data.dly_ticket_log.length, 1);
  const restored = await env.restart().createSubsystem('ticket', body(), 'owner', []);
  assert.equal(restored.id, first.id);
  assert.equal(restored.number, first.number);
  assert.equal(env.database.data.dly_ticket_log.length, 1);
  const another = await env.service.createSubsystem('ticket', body('00000000-0000-4000-8000-000000000019'), 'owner', []);
  assert.notEqual(another.number, first.number);
  assert.equal(creates(env).length, 2);
  await assert.rejects(env.service.createSubsystem('ticket', { ...body(), note: '改同一请求' }, 'owner', []));
  assert.equal(creates(env).length, 2);
});

test('他人、过期版本、跨网格、跨项目、未关联及实际执行后均在正式创建前阻断', async () => {
  const statuses = { other: 403, revision: 409, grid: 403, project: 409, unlinked: 400, execution: 403, closed: 403 };
  for (const mode of ['other', 'revision', 'grid', 'project', 'unlinked', 'execution', 'closed']) {
    const env = fixture(), input = body();
    if (mode === 'revision') input.revision = 1;
    if (mode === 'grid') env.base.rows.get('recProject').fields['所属服务网格'] = ['recOtherGrid'];
    if (mode === 'project') input.projectId = 'recOther';
    if (mode === 'unlinked') env.row.projectId = null;
    if (mode === 'execution') env.settings.actualExecution = true;
    if (mode === 'closed') env.row.status = 'completed';
    await assert.rejects(env.service.createSubsystem('ticket', input, mode === 'other' ? 'someone' : 'owner', []),
      error => error.getStatus() === statuses[mode], mode);
    assert.equal(creates(env).length, 0, mode);
  }
});

test('软件组合、未知方案及额外名称编码拒绝，四类模板取软件系统且方案为空可创建', async () => {
  const env = fixture();
  for (const patch of [
    { softwareSystem: '车位引导系统' }, { solution: ['出入口', '充电'] }, { solution: '不存在' },
    { name: '' }, { parkcode: '不应填写' },
  ]) await assert.rejects(env.service.createSubsystem('ticket', { ...body(), ...patch }, 'owner', []));
  assert.equal(creates(env).length, 0);
  for (const [index, system] of SOFTWARE_SYSTEM_OPTIONS.entries()) {
    const input = { ...body(`00000000-0000-4000-8000-00000000002${index}`), softwareSystem: system, softwareType: SOFTWARE_TYPES_BY_SYSTEM[system][0] };
    const result = await env.service.createSubsystem('ticket', input, 'owner', []);
    const classification = softwareSystemPhotoCategories(result.record.values['软件系统'], result.record.values['软件类型']);
    assert.deepEqual(classification.photoCategories, [String(index)]);
    assert.deepEqual(classification.missingFields, []);
  }
});

test('外部写入响应丢失及后续权限变化保留原请求，恢复后不会重复创建', async () => {
  const env = fixture();
  env.base.loseNextResponse();
  await assert.rejects(env.service.createSubsystem('ticket', body(), 'owner', []), error =>
    error.getStatus() === 502 && error.getResponse().creationMayExist === true);
  env.settings.allowed = false;
  await assert.rejects(env.service.createSubsystem('ticket', body(), 'owner', []), error =>
    error.getStatus() === 502 && error.getResponse().creationMayExist === true);
  env.settings.allowed = true;
  const recovered = await env.service.createSubsystem('ticket', body(), 'owner', []);
  assert.equal(recovered.reused, true);
  assert.equal(creates(env).length, 1);
  assert.equal(env.database.data.dly_ticket_log.length, 1);
});

test('任务负责人变更后仍按原创建身份恢复同一持久化请求，不因身份变化重复建档', async () => {
  const env = fixture();
  env.base.loseNextResponse();
  await assert.rejects(env.service.createSubsystem('ticket', body(), 'owner', []), error => error.getStatus() === 502);
  env.settings.actor = 'new-owner';
  await assert.rejects(env.service.createSubsystem('ticket', body(), 'owner', []), error => error.getStatus() === 502);
  const recovered = await env.service.createSubsystem('ticket', body(), 'new-owner', []);
  assert.equal(recovered.reused, true);
  assert.equal(creates(env).length, 1);
  assert.equal(env.database.data.dly_ticket_log.length, 1);
  assert.equal(env.database.data.dly_ticket_log[0].operator, 'new-owner');
});

test('旧版已知创建结果仅恢复不新建，旧结果不明保留待核对，未发送旧表单要求刷新', async () => {
  const legacy = {
    requestId: body().requestId, revision: 2, projectRecordId: 'recProject',
    name: '旧请求子系统', softwareType: 'ACMS', solutionTags: ['出入口'], remark: '',
  };
  const env = fixture();
  const values = { 业务系统名称: legacy.name, 软件类型: legacy.softwareType, 所属项目: ['recProject'],
    解决方案标签: legacy.solutionTags, 实例核实状态: '待核实', 演示数据: false, 备注: '' };
  const ledger = { paramKey: `delivery-grid-create:ticket:subsystems:${legacy.requestId}`, paramValue: JSON.stringify({
    kind: 'subsystems', fingerprint: createHash('sha256').update(JSON.stringify(values)).digest('hex'),
    writeAttempted: true, recordId: 'recLegacy',
  }) };
  env.database.data.dly_sys_param.push(ledger);
  env.base.rows.set('recLegacy', { record_id: 'recLegacy', fields: values });
  const recovered = await env.service.createSubsystem('ticket', legacy, 'owner', []);
  assert.equal(recovered.id, 'base:recLegacy');
  assert.equal(recovered.legacy, true);
  assert.equal(creates(env).length, 0);
  env.base.rows.get('recLegacy').record_id = 'recUnexpected';
  await assert.rejects(env.service.createSubsystem('ticket', legacy, 'owner', []), error => error.getStatus() === 502);
  env.base.rows.get('recLegacy').record_id = 'recLegacy';
  ledger.paramValue = JSON.stringify({ ...JSON.parse(ledger.paramValue), recordId: undefined });
  await assert.rejects(env.service.createSubsystem('ticket', legacy, 'owner', []), error =>
    error.getStatus() === 502 && error.getResponse().creationMayExist === true);
  env.database.data.dly_sys_param.length = 0;
  await assert.rejects(env.service.createSubsystem('ticket', legacy, 'owner', []), error => error.getStatus() === 400);
  assert.equal(creates(env).length, 0);
});
