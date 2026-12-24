require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { LicenseParkCodeBackfillService } =
  require('../server/modules/delivery/legacy/modules/subsystem/license-parkcode-backfill.service.ts');
const { BaseRepository } = require('../server/modules/service-center/base.repository.ts');
const larkModule = require('../server/common/lark-openapi.ts');

const dialect = new PgDialect();
const camel = value => value.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function database(initialRow) {
  const rows = { dly_license_apply: [structuredClone(initialRow)], dly_license_flow_log: [] };
  const matches = (row, predicate) => {
    if (!predicate) return true;
    const query = dialect.sqlToQuery(predicate);
    if (query.sql.includes('"feishu_status"'))
      return row.id === query.params[0] && row.feishuInstanceCode === query.params[1] &&
        row.feishuStatus === query.params[2];
    return row.id === query.params[0];
  };
  const operation = {
    select: projection => ({ from: table => {
      let predicate;
      const query = {
        where: value => { predicate = value; return query; },
        limit: () => query,
        for: () => query,
        then: (resolve, reject) => Promise.resolve().then(() => {
          const values = rows[getTableName(table)].filter(row => matches(row, predicate));
          return values.map(row => projection
            ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, row[camel(column.name)]]))
            : structuredClone(row));
        }).then(resolve, reject),
      };
      return query;
    } }),
    update: table => ({ set: patch => ({ where: predicate => {
      const run = () => rows[getTableName(table)].filter(row => matches(row, predicate))
        .map(row => { Object.assign(row, structuredClone(patch)); return structuredClone(row); });
      return { returning: async () => run(), then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject) };
    } }) }),
    insert: () => ({ values: input => Promise.resolve().then(() => {
      rows.dly_license_flow_log.push(structuredClone(input));
    }) }),
    execute: async statement => {
      const query = dialect.sqlToQuery(statement);
      if (query.sql.includes('pg_advisory_xact_lock'))
        assert.match(query.sql, /::text AS locked/i, '生产驱动不能序列化PostgreSQL void结果');
      return [];
    },
  };
  const db = {
    ...operation,
    rows,
    transaction: async action => action(db),
  };
  return db;
}

function base(initial = {}, options = {}) {
  const records = Object.fromEntries(Object.entries({
    recMain: { name: '主子系统', code: initial.recMain ?? '' },
    recOne: { name: '延期一', code: initial.recOne ?? '' },
    recTwo: { name: '延期二', code: initial.recTwo ?? '' },
  }).map(([id, value]) => [id, { record_id: id, fields: {
    '业务系统名称': value.name,
    '业务系统parkcode': value.code,
  } }]));
  return {
    writes: [],
    async writeApprovedSubsystemParkCode(id, parkCode) {
      const row = records[id];
      if (!row) throw new Error('missing target');
      if (options.failIds?.includes(id)) throw new Error('controlled write failure');
      const previous = row.fields['业务系统parkcode'] || '';
      if (previous === parkCode) return { result: 'already', row, previous };
      if (previous) return { result: 'conflict', row, previous };
      row.fields['业务系统parkcode'] = parkCode;
      this.writes.push({ id, parkCode });
      return { result: 'written', row, previous };
    },
  };
}

function applicationPayload() {
  return {
    subsystem_id: 'recMain',
    subsystem_ref: { source: 'base', id: 'recMain', projectIds: ['recProject'] },
    pro_name: '主子系统',
    park_code: '',
    extension_projects: [{
      subsystem_id: 'recOne',
      subsystem_ref: { source: 'base', id: 'recOne', projectIds: ['recProject'] },
      pro_name: '延期一',
      park_code: '',
    }, {
      subsystem_id: 'recTwo',
      subsystem_ref: { source: 'base', id: 'recTwo', projectIds: ['recProject'] },
      pro_name: '延期二',
      park_code: '',
    }],
  };
}

function row(payload = applicationPayload(), instance = 'instance-current') {
  return {
    id: randomUUID(), applyPayload: payload, feishuInstanceCode: instance,
    feishuStatus: 'APPROVED', parkCode: payload.park_code || null,
  };
}

function form(main, extensions) {
  const item = (id, name, value) => ({ id, name, type: 'input', value });
  const rows = (extensions || []).map(([project, parkCode]) => [
    item('widget17472172934980001', '项目名称', project),
    item('widget17472173115890001', '车场编码', parkCode),
  ]);
  const widgets = [item('widget17333032187190001', '车场编码', main)];
  if (extensions) widgets.push({
    id: 'widget17472172773460001', name: '项目信息及车场编码', type: 'fieldList', value: rows,
  });
  return JSON.stringify(widgets);
}

test('writes the main and each extension target, then reads the approved codes back', async () => {
  const license = row();
  const db = database(license);
  const service = new LicenseParkCodeBackfillService(db, base());
  const state = await service.processApproved(license, form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  assert.equal(state.status, 'completed');
  assert.deepEqual(state.results.map(result => [result.targetId, result.status, result.officialCode]), [
    ['recMain', 'completed', 'MAIN-A'], ['recOne', 'completed', 'PARK-1'], ['recTwo', 'completed', 'PARK-2'],
  ]);
  assert.equal(db.rows.dly_license_apply[0].parkCode, 'MAIN-A');
  assert.equal(db.rows.dly_license_flow_log.length, 1);
});

test('repeat processing is idempotent and does not duplicate logs', async () => {
  const license = row();
  const db = database(license);
  const source = base();
  const service = new LicenseParkCodeBackfillService(db, source);
  const first = await service.processApproved(license, form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  const second = await service.processApproved(
    db.rows.dly_license_apply[0], form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]),
  );
  assert.equal(second.status, 'completed');
  assert.deepEqual(second.results.map(result => result.status), ['already', 'already', 'already']);
  assert.deepEqual(db.rows.dly_license_flow_log.map(item => item.action), ['parkcode_completed']);
  assert.equal(db.rows.dly_license_flow_log.length, 1);
  assert.deepEqual(source.writes, [
    { id: 'recMain', parkCode: 'MAIN-A' },
    { id: 'recOne', parkCode: 'PARK-1' },
    { id: 'recTwo', parkCode: 'PARK-2' },
  ]);
  assert.equal(first.completedAt, second.completedAt);
});

test('a different existing official code stays untouched and is marked as a conflict', async () => {
  const license = row();
  const db = database(license);
  const service = new LicenseParkCodeBackfillService(db, base({ recMain: 'EXISTING-A' }));
  const state = await service.processApproved(license, form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  assert.equal(state.status, 'partial');
  assert.equal(state.results[0].status, 'conflict');
  assert.equal(state.results[0].officialCode, 'EXISTING-A');
});

test('missing or placeholder approval codes never overwrite or invent an official value', async () => {
  const license = row();
  const db = database(license);
  const service = new LicenseParkCodeBackfillService(db, base());
  const state = await service.processApproved(license, form('无', [['延期一', '暂无'], ['延期二', 'PARK-2']]));
  assert.equal(state.status, 'partial');
  assert.equal(state.results[0].status, 'missing');
  assert.equal(state.results[1].status, 'missing');
  assert.equal(state.results[2].status, 'completed');
});

test('reordered or renamed extension rows are blocked instead of crossing targets', async () => {
  const license = row();
  const db = database(license);
  const source = base();
  const service = new LicenseParkCodeBackfillService(db, source);
  const state = await service.processApproved(license, form('MAIN-A', [['延期二', 'WRONG'], ['延期一', 'PARK-1']]));
  assert.equal(state.status, 'partial');
  assert.ok(state.results.slice(1).every(result => result.status === 'invalid_target'));
  assert.deepEqual(source.writes, [{ id: 'recMain', parkCode: 'MAIN-A' }]);
});

test('a write failure retries later through the already-written Base value and does not add another log', async () => {
  const license = row();
  const db = database(license);
  let failed = true;
  const source = {
    writes: [],
    async writeApprovedSubsystemParkCode(id, parkCode) {
      if (id === 'recMain' && failed) throw new Error('controlled');
      this.writes.push({ id, parkCode });
      return { result: 'written', row: null, previous: '' };
    },
  };
  const service = new LicenseParkCodeBackfillService(db, source);
  const failedState = await service.processApproved(license, form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  assert.equal(failedState.status, 'partial');
  failed = false;
  const recovered = await service.processApproved(
    db.rows.dly_license_apply[0], form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]),
  );
  assert.equal(recovered.status, 'completed');
  assert.equal(db.rows.dly_license_apply[0].parkCode, 'MAIN-A');
  assert.equal(db.rows.dly_license_flow_log.length, 2);
  assert.ok(recovered.attempts > failedState.attempts);
});

test('a stale approval row cannot save its result over a resubmitted application', async () => {
  const current = row(applicationPayload(), 'instance-current');
  const stale = { ...structuredClone(current), feishuInstanceCode: 'instance-old' };
  const db = database(current);
  const source = base();
  const service = new LicenseParkCodeBackfillService(db, source);
  await assert.rejects(service.processApproved(stale, form('MAIN-A')), /审批实例/);
  assert.deepEqual(source.writes, []);
  assert.equal(db.rows.dly_license_apply[0].applyPayload.parkcode_backfill, undefined);
});

test('Chinese project text in the code field stays missing while valid extension targets proceed', async () => {
  const license = row(), source = base(), service = new LicenseParkCodeBackfillService(database(license), source);
  const state = await service.processApproved(license, form('项目名称误填', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  assert.equal(state.results[0].status, 'missing');
  assert.equal(state.status, 'partial');
  assert.deepEqual(source.writes.map(item => item.id), ['recOne', 'recTwo']);
});

test('invalid or duplicate extension targets remain visible and do not receive a write', async () => {
  const payload = applicationPayload();
  payload.extension_projects[0].subsystem_ref.id = 'recMain';
  payload.extension_projects[0].subsystem_id = 'recMain';
  delete payload.extension_projects[1].subsystem_ref;
  const license = row(payload), source = base();
  const state = await new LicenseParkCodeBackfillService(database(license), source)
    .processApproved(license, form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]));
  assert.equal(state.results.length, 3);
  assert.ok(state.results.slice(1).every(result => result.status === 'invalid_target'));
  assert.deepEqual(source.writes.map(item => item.id), ['recMain']);
});

test('a non-approved current instance cannot write any target', async () => {
  const license = row(), source = base();
  license.feishuStatus = 'PENDING';
  await assert.rejects(new LicenseParkCodeBackfillService(database(license), source)
    .processApproved(license, form('MAIN-A')), /审批实例/);
  assert.deepEqual(source.writes, []);
});

test('Base writes survive a failed local confirmation and are reconciled without duplicate writes', async () => {
  const license = row(), source = base(), db = database(license);
  const originalUpdate = db.update;
  let fail = true;
  db.update = table => fail ? { set: () => ({ where: () => ({ returning: async () => {
    fail = false;
    throw Error('controlled local confirmation failure');
  } }) }) } : originalUpdate(table);
  const service = new LicenseParkCodeBackfillService(db, source);
  const submitted = form('MAIN-A', [['延期一', 'PARK-1'], ['延期二', 'PARK-2']]);
  await assert.rejects(service.processApproved(license, submitted), /local confirmation/);
  assert.equal(db.rows.dly_license_apply[0].applyPayload.parkcode_backfill, undefined);
  const state = await service.processApproved(db.rows.dly_license_apply[0], submitted);
  assert.equal(state.status, 'completed');
  assert.equal(source.writes.length, 3);
  assert.ok(state.results.every(result => result.status === 'already'));
});

test('requiresAutomaticWork compensates approved failed work and ignores completed terminal work', () => {
  const source = row();
  const service = new LicenseParkCodeBackfillService(database(source));
  assert.equal(service.requiresAutomaticWork(source), true);
  source.applyPayload.parkcode_backfill = {
    version: 1, instanceCode: source.feishuInstanceCode, status: 'completed',
  };
  assert.equal(service.requiresAutomaticWork(source), false);
});

test('controlled Base write uses the subsystem table, code and business name and verifies the readback', async () => {
  const original = larkModule.callLarkJson;
  let request;
  larkModule.callLarkJson = async (_meta, callback) => {
    const client = { request: async options => { request = options; return {
      data: { record: { record_id: 'recMain', fields: { '业务系统parkcode': 'MAIN-A' } } },
    }; } };
    return callback(client);
  };
  class ControlledBase extends BaseRepository {
    configured() { return true; }
    async get() { return { record_id: 'recMain', fields: {
      '业务系统parkcode': request?.method === 'PUT' ? 'MAIN-A' : '',
      '业务系统名称': '主子系统', '所属项目': ['recProject'],
    } }; }
  }
  try {
    const repository = new ControlledBase();
    const result = await repository.writeApprovedSubsystemParkCode('recMain', 'MAIN-A', {
      projectId: 'recProject', name: '主子系统',
    });
    assert.equal(result.result, 'written');
    assert.match(request.url, /tables\/tbloAMJfYOKuXrxI\/records\/recMain$/);
    assert.deepEqual(request.data, { fields: { '业务系统parkcode': 'MAIN-A', '业务系统名称': '主子系统' } });
  } finally {
    larkModule.callLarkJson = original;
  }
});

test('reconciliation of an already-written target also invalidates old directory caches', async () => {
  class RecoveredBase extends BaseRepository {
    configured() { return true; }
    async get() { return { record_id: 'recMain', fields: {
      '业务系统parkcode': 'MAIN-A', '业务系统名称': '主子系统', '所属项目': ['recProject'],
    } }; }
  }
  const repository = new RecoveredBase();
  let cleared = 0;
  repository.reads.invalidateArchives = async () => { cleared++; };
  const result = await repository.writeApprovedSubsystemParkCode('recMain', 'MAIN-A', {
    projectId: 'recProject', name: '主子系统',
  });
  assert.equal(result.result, 'already');
  assert.equal(cleared, 1);
});
