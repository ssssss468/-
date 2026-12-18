require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { createHash } = require('node:crypto');
const { createDatabase } = require('./subsystem-create-store.cjs');
const root = path.resolve(__dirname, '..');
let nativeCall;
const cached = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (cached.has(file)) return cached.get(file).exports;
  const loaded = new Module(file, module);
  cached.set(file, loaded);
  loaded.paths = module.paths;
  loaded.require = name => {
    if (name.includes('common/lark-openapi')) return { callLarkJson: (...args) => nativeCall(...args) };
    if (/(?:base\.repository|project-setup\.service|project-association\.service|subsystem-association\.service)$/.test(name))
      return new Proxy({}, { get: (_, key) => class { static name = key; } });
    if (name.startsWith('@shared/')) return load('shared/' + name.slice(8) + '.ts');
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name + '.ts')));
    return require(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true },
  }).outputText, file);
  return loaded.exports;
}
const { GridAssociationCreateService } = load('server/modules/delivery/grid-association-create.service.ts');
const { SubsystemCreateService } = load('server/modules/service-center/subsystem-create.service.ts');
const { SubsystemNumberService } = load('server/modules/service-center/subsystem-number.service.ts');
const { canReplaceGridCreationRequest } = load('shared/grid-creation-error.ts');
const schema = load('server/modules/delivery/legacy/database/schema.ts');
const fields = {
  projects: [
    ['项目名称', 1], ['详细地址', 1], ['所属服务网格', 21], ['接单责任归属', 3], ['演示数据', 7],
    ['建档来源', 3], ['售后负责经销商', 18], ['项目指定接单负责人', 18], ['备注', 1], ['省', 1], ['市', 1], ['区／县', 1],
  ],
  subsystems: [
    ['业务系统名称', 1], ['软件类型', 1], ['所属项目', 21], ['实例核实状态', 3], ['演示数据', 7], ['备注', 1], ['解决方案标签', 4],
    ['子系统编号', 1], ['软件系统', 3],
  ],
};
function database() {
  const dialect = new PgDialect();
  const data = { dly_sys_param: [], dly_ticket_log: [], dly_service_project: [{ id: 'sql-project', source: 'target_base:recProject' }] };
  const matches = (row, predicate) => {
    const query = dialect.sqlToQuery(predicate);
    return [...query.sql.matchAll(/"[^"]+"\."([^"]+)" = \$(\d+)/g)].every(([, field, position]) =>
      row[field.replace(/_([a-z])/g, (_, char) => char.toUpperCase())] === query.params[Number(position) - 1]);
  };
  const db = {
    data,
    select() {
      return { from(table) {
        return { where: async predicate => structuredClone(data[getTableName(table)].filter(row => matches(row, predicate))) };
      } };
    },
    insert(table) {
      return { values(value) {
        const write = () => {
          const rows = data[getTableName(table)];
          if (!value.paramKey || !rows.some(row => row.paramKey === value.paramKey)) rows.push({ ...structuredClone(value), id: 'ledger-' + rows.length });
        };
        return { onConflictDoNothing: async () => write(), then: (resolve, reject) => Promise.resolve().then(write).then(resolve, reject) };
      } };
    },
    update(table) {
      return { set(patch) { return { where(predicate) {
        const write = () => {
          const rows = data[getTableName(table)].filter(row => matches(row, predicate));
          rows.forEach(row => Object.assign(row, structuredClone(patch)));
          return rows.map(row => ({ id: row.id }));
        };
        return { returning: async () => write() };
      } }; } };
    },
    async transaction(work) { return work(db); },
  };
  return db;
}
function fixture(linked = false) {
  const db = database(), writes = [], tokenRows = new Map(), records = new Map();
  records.set('recProject', { record_id: 'recProject', fields: { 项目名称: '正式项目', 所属服务网格: ['recGrid'] } });
  const row = { id: 'ticket', ticketType: 'delivery', needConstruction: true, dispatchMode: 'required',
    status: 'pending_project', currentNode: null, deliveryRevision: 2, projectId: linked ? 'sql-project' : null };
  const settings = { allowed: true, gridId: 'recGrid', failRead: false, wrongSchema: false, failWrite: false,
    actualExecution: false, missingFields: false, fieldPermission: false };
  const association = {
    async authorizeGridTask(_id, user) {
      if (!settings.allowed || user !== 'owner') throw new Error('仅本单网格员可办理');
      return { row: structuredClone(row), gridStaffId: 'owner' };
    },
    async gridReferences() { return ['recGrid']; },
    async assertGridProject(_id, _user, _roles, project) {
      if (!project.fields['所属服务网格'].includes('recGrid')) throw new Error('跨网格项目');
    },
  };
  const base = {
    configured: () => true,
    reads: { invalidateArchives: async () => {} },
    async get(_kind, id) {
      if (settings.failRead && id.startsWith('recCreated')) throw new Error('回读暂不可用');
      return records.get(id);
    },
    async search(kind, _fields, filter) {
      const number = filter?.conditions?.find(condition => condition.field_name === '子系统编号')?.value[0];
      return { items: kind === 'subsystems' ? [...records.values()].filter(record =>
        record.fields['子系统编号'] === number) : [], has_more: false };
    },
    async assertSubsystemCreateSchema() {
      const response = await nativeCall({}, client => client.request({ method: 'GET', url: 'tbloAMJfYOKuXrxI' }));
      if (!response.data?.items) throw Error('正式档案字段读取不完整');
      for (const name of ['子系统编号', '软件系统'])
        if (!response.data.items.some(field => field.field_name === name)) throw Error('字段已变化');
    },
    async createOfficialSubsystem(values, identity) {
      const result = await nativeCall({}, client => client.request({
        method: 'POST', url: 'tbloAMJfYOKuXrxI',
        params: { client_token: createHash('sha256').update(identity).digest('hex') },
        data: { records: [{ fields: values }] },
      }));
      return result.data.records[0];
    },
  };
  const setup = { async prepare(values) {
    if (values['接单责任归属'] === '服务商负责' && !values['售后负责经销商']?.length) throw new Error('请选择负责售后的经销商');
    Object.assign(values, { 省: '广东省', 市: '佛山市', '区／县': '禅城区', 所属服务网格: [settings.gridId] });
  } };
  nativeCall = async (_context, work) => work({ async request(request) {
    const kind = request.url.includes('tbloAMJfYOKuXrxI') ? 'subsystems' : 'projects';
    if (request.method === 'GET' && settings.fieldPermission) throw new Error('正式表字段无读取权限或已不存在');
    if (request.method === 'GET' && settings.missingFields) return { code: 0, data: {} };
    if (request.method === 'GET') return { code: 0, data: { items: fields[kind].filter(([name]) => !settings.wrongSchema || name !== '软件系统')
      .map(([field_name, type]) => ({ field_name, type, property: { options: [
        { name: field_name === '实例核实状态' ? '待核实' : field_name === '建档来源' ? '交付工单' : '出入口' },
      ] } })) } };
    if (settings.failWrite) throw new Error('应用缺少写入权限');
    if (!tokenRows.has(request.params.client_token)) {
      const record = { record_id: 'recCreated' + (writes.length + 1), fields: structuredClone(request.data.records[0].fields) };
      records.set(record.record_id, record); tokenRows.set(request.params.client_token, record);
      writes.push(request);
    }
    return { code: 0, data: { records: [tokenRows.get(request.params.client_token)] } };
  } });
  const subsystems = { async preparationPermission() {
    return { canEdit: !settings.actualExecution, lockedReason: settings.actualExecution ? '已有实际调试执行资料，不能调整关联' : '' };
  } };
  const commonDatabase = createDatabase();
  const creator = new SubsystemCreateService(base, new SubsystemNumberService(commonDatabase), commonDatabase);
  return { db, row, writes, records, settings, service: new GridAssociationCreateService(db, base, setup, association, subsystems, creator) };
}
const projectBody = { requestId: '00000000-0000-4000-8000-000000000001', revision: 2,
  values: { 项目名称: '新项目', 详细地址: '广东省佛山市禅城区真实地址', 接单责任归属: '我方网格负责' } };
const subsystemBody = { requestId: '00000000-0000-4000-8000-000000000002', revision: 2,
  projectId: 'recProject', name: '新子系统', softwareSystem: '停车收费系统', softwareType: 'ACMS', solution: '', note: '' };

test('正式项目创建写正式表并回读，不推进工单', async () => {
  const env = fixture(), before = structuredClone(env.row);
  const saved = await env.service.createProject('ticket', projectBody, 'owner', []);
  assert.equal(saved.id, 'recCreated1'); assert.equal(saved.name, '新项目');
  assert.ok(env.writes[0].url.includes('tbl9nf9AznlIrZZZ'));
  assert.deepEqual(env.writes[0].data.records[0].fields['所属服务网格'], ['recGrid']);
  assert.deepEqual(env.row, before); assert.equal(env.db.data.dly_ticket_log.length, 1);
});
test('同请求重试复用已创建档案且仅记录一次', async () => {
  const env = fixture();
  const first = await env.service.createProject('ticket', projectBody, 'owner', []);
  assert.deepEqual(await env.service.createProject('ticket', projectBody, 'owner', []), first);
  assert.equal(env.writes.length, 1); assert.equal(env.db.data.dly_ticket_log.length, 1);
});
test('同创建请求不可变更内容制造另一份档案', async () => {
  const env = fixture();
  await env.service.createProject('ticket', projectBody, 'owner', []);
  await assert.rejects(env.service.createProject('ticket', { ...projectBody, values: { ...projectBody.values, 项目名称: '另一个名称' } }, 'owner', []),
    error => error.getStatus() === 502 && error.cause.message.includes('内容已变化'));
  assert.equal(env.writes.length, 1);
});
test('他人、过期版本、已开始调试在任何写入前拒绝', async () => {
  for (const mode of ['actor', 'revision', 'execution']) {
    const env = fixture();
    if (mode === 'execution') Object.assign(env.row, { currentNode: 'debugging', status: 'in_progress' });
    await assert.rejects(env.service.createProject('ticket',
      mode === 'revision' ? { ...projectBody, revision: 1 } : projectBody,
      mode === 'actor' ? 'other' : 'owner', []));
    assert.equal(env.writes.length, 0);
  }
});
test('跨网格新项目地址被服务端拒绝', async () => {
  const env = fixture(); env.settings.gridId = 'recForeign';
  await assert.rejects(env.service.createProject('ticket', projectBody, 'owner', []), /本人管理的网格/);
  assert.equal(env.writes.length, 0);
});
test('正式项目表单缺项及未知字段不能写入', async () => {
  for (const values of [{ ...projectBody.values, 项目名称: '' }, { ...projectBody.values, 项目状态: '使用中' }]) {
    const env = fixture();
    await assert.rejects(env.service.createProject('ticket', { ...projectBody, values }, 'owner', []));
    assert.equal(env.writes.length, 0);
  }
});
test('子系统创建正式Base并留空ParkCode和授权时间', async () => {
  const env = fixture(true);
  const saved = await env.service.createSubsystem('ticket', subsystemBody, 'owner', []);
  assert.equal(saved.id, 'base:recCreated1'); assert.equal(saved.parkcode, null);
  const written = env.writes[0].data.records[0].fields;
  assert.deepEqual(written['所属项目'], ['recProject']); assert.equal(written['实例核实状态'], '待核实');
  assert.equal(written['子系统名称'], '新子系统');
  assert.equal(written['业务系统名称'], undefined);
  assert.equal(written['业务系统parkcode'], undefined); assert.equal(written['授权有效期'], undefined);
  assert.ok(env.writes[0].url.includes('tbloAMJfYOKuXrxI'));
});
test('跨项目子系统创建被拒绝且不写档案', async () => {
  const env = fixture(true);
  env.records.set('recOther', { record_id: 'recOther', fields: { 所属服务网格: ['recGrid'] } });
  await assert.rejects(env.service.createSubsystem('ticket', { ...subsystemBody, projectId: 'recOther' }, 'owner', []), /当前关联项目不同/);
  assert.equal(env.writes.length, 0);
});
test('跨网格子系统创建被拒绝且不写档案', async () => {
  const env = fixture(true); env.records.get('recProject').fields['所属服务网格'] = ['recForeign'];
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), /跨网格/);
  assert.equal(env.writes.length, 0);
});
test('字段漂移和无效解决方案标签不能猜写', async () => {
  const env = fixture(true); env.settings.wrongSchema = true;
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), /字段已变化/);
  env.settings.wrongSchema = false;
  await assert.rejects(env.service.createSubsystem('ticket', { ...subsystemBody, solution: '不存在的标签' }, 'owner', []));
  assert.equal(env.writes.length, 0);
});
test('创建后回读失败可恢复同一正式记录', async () => {
  const env = fixture(true); env.settings.failRead = true;
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => error.getStatus() === 502);
  env.settings.failRead = false;
  const saved = await env.service.createSubsystem('ticket', subsystemBody, 'owner', []);
  assert.equal(saved.id, 'base:recCreated1'); assert.equal(env.writes.length, 1);
});
test('外部写入权限失败不伪报创建成功', async () => {
  const env = fixture(true); env.settings.failWrite = true;
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => error.getStatus() === 502);
  assert.equal(env.db.data.dly_ticket_log.length, 0);
});
test('创建选项核验正式schema并共享软件系统与联动枚举，只返回本单项目', async () => {
  const env = fixture(true), options = await env.service.options('ticket', 'owner', []);
  assert.equal(options.softwareSystems.length, 4);
  assert.ok(options.softwareTypes['停车收费系统'].includes('ACMS'));
  assert.equal(options.solutions.length, 6);
  assert.deepEqual(options.projects.map(project => project.id), ['recProject']);
});
test('项目创建选项不依赖子系统schema', async () => {
  const env = fixture(); env.settings.wrongSchema = true;
  const options = await env.service.options('ticket', 'owner', [], 'project');
  assert.ok(options.projectFields.includes('项目名称'));
  assert.deepEqual(options.solutionOptions, []);
});
test('解决方案选填，明确软件系统的子系统可留空方案创建', async () => {
  const env = fixture(true);
  await env.service.createSubsystem('ticket', subsystemBody, 'owner', []);
  assert.deepEqual(env.writes[0].data.records[0].fields['解决方案标签'], []);
  assert.equal(env.writes.length, 1);
});
test('已有真实调试资料时选项及创建均复用关联权限拒绝', async () => {
  const env = fixture(true); env.settings.actualExecution = true;
  await assert.rejects(env.service.options('ticket', 'owner', [], 'subsystem'), /实际调试执行资料/);
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), /实际调试执行资料/);
  assert.equal(env.writes.length, 0);
});
test('无本人任务权限时创建选项不对外读取正式档案', async () => {
  const env = fixture(); env.settings.allowed = false;
  await assert.rejects(env.service.options('missing', 'owner', [], 'project'), /网格员/);
  assert.equal(env.writes.length, 0);
});
test('正式字段无权限或返回不完整时明确失败', async () => {
  const env = fixture(true); env.settings.fieldPermission = true;
  await assert.rejects(env.service.options('ticket', 'owner', [], 'project'), /无读取权限/);
  env.settings.fieldPermission = false; env.settings.missingFields = true;
  await assert.rejects(env.service.options('ticket', 'owner', [], 'subsystem'), /字段读取不完整/);
  assert.equal(env.writes.length, 0);
});
test('相同请求并发重试以外部幂等键创建同一对象', async () => {
  const env = fixture(true);
  const saved = await Promise.all([
    env.service.createSubsystem('ticket', subsystemBody, 'owner', []),
    env.service.createSubsystem('ticket', subsystemBody, 'owner', []),
  ]);
  assert.equal(saved[0].id, saved[1].id); assert.equal(env.writes.length, 1);
  assert.equal(env.db.data.dly_ticket_log.length, 1);
});
test('待施工仍可创建子系统准备档案', async () => {
  const env = fixture(true); Object.assign(env.row, { currentNode: 'construction', status: 'pending_construction' });
  assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
});
test('待审批回填仍可在统一权限允许时准备子系统', async () => {
  const env = fixture(true); Object.assign(env.row, { currentNode: 'debugging', status: 'pending_debug_approval' });
  assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
});
test('项目已关联不能另建项目，但原成功请求可恢复', async () => {
  const env = fixture(true);
  await assert.rejects(env.service.createProject('ticket', projectBody, 'owner', []), /已关联项目/);
  env.row.projectId = null;
  const first = await env.service.createProject('ticket', projectBody, 'owner', []);
  env.row.projectId = 'sql-project';
  assert.deepEqual(await env.service.createProject('ticket', projectBody, 'owner', []), first);
  assert.equal(env.writes.length, 1);
});
test('写入成功后首次与重试回读403均归一可恢复502且前端保留请求', async () => {
  const env = fixture(true), original = env.service.base.get;
  env.service.base.get = async (kind, id) => {
    if (id.startsWith('recCreated')) throw new (require('@nestjs/common').ForbiddenException)('写后回读无权限');
    return original(kind, id);
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => {
      assert.equal(error.getStatus(), 502);
      assert.equal(error.getResponse().creationMayExist, true);
      assert.equal(canReplaceGridCreationRequest({ response: { status: error.getStatus(), data: error.getResponse() } }), false);
      return true;
    });
  }
  assert.equal(env.writes.length, 1);
  assert.equal(JSON.parse(env.db.data.dly_sys_param[0].paramValue).writeAttempted, true);
  env.service.base.get = original;
  assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
  assert.equal(env.writes.length, 1);
});
test('写后缓存失效403不会成为可改资料的前置失败', async () => {
  const env = fixture(true);
  const original = env.service.base.reads.invalidateArchives;
  env.service.base.reads.invalidateArchives = async () => { throw new (require('@nestjs/common').ForbiddenException)('缓存失效失败'); };
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => error.getStatus() === 502);
  assert.equal(env.writes.length, 1);
  env.service.base.reads.invalidateArchives = original;
  assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
  assert.equal(env.writes.length, 1);
});
test('写后审计事务提交400保留已发请求并由同一外部幂等键恢复', async () => {
  const env = fixture(true), original = env.db.transaction;
  env.db.transaction = async () => { throw new (require('@nestjs/common').BadRequestException)('事务提交失败'); };
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => error.getStatus() === 502);
  assert.equal(env.writes.length, 1);
  const state = JSON.parse(env.db.data.dly_sys_param[0].paramValue);
  assert.equal(state.writeAttempted, true); assert.equal(state.recordId, undefined);
  env.db.transaction = original;
  assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
  assert.equal(env.writes.length, 1); assert.equal(env.db.data.dly_ticket_log.length, 1);
});
test('重试时前置权限变化仍保留已发创建请求', async () => {
  const env = fixture(true);
  await env.service.createSubsystem('ticket', subsystemBody, 'owner', []);
  env.settings.allowed = false;
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []), error => {
    assert.equal(error.getStatus(), 502);
    return true;
  });
  assert.equal(env.writes.length, 1);
});
test('前端仅明确未写入的400或403可更改请求，其余保留原UUID', () => {
  assert.equal(canReplaceGridCreationRequest({ response: { status: 400 } }), true);
  assert.equal(canReplaceGridCreationRequest({ response: { status: 403 } }), true);
  for (const status of [409, 500, 502, 503]) assert.equal(canReplaceGridCreationRequest({ response: { status } }), false);
  assert.equal(canReplaceGridCreationRequest({ response: { status: 403, data: { creationMayExist: true } } }), false);
  assert.equal(canReplaceGridCreationRequest({ response: { status: 400, data: { error: { creationMayExist: true } } } }), false);
  assert.equal(canReplaceGridCreationRequest(new Error('network disconnected')), false);
});
