require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const lark = require('../server/common/lark-openapi.ts');
const { LicenseApprovalService } =
  require('../server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts');
const { LicenseParkCodeBackfillService } =
  require('../server/modules/delivery/legacy/modules/subsystem/license-parkcode-backfill.service.ts');

const dialect = new PgDialect();
const camel = key => key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const form = JSON.stringify([{ id: 'widget17333032187190001', name: '车场编码', type: 'input', value: 'PARK-APPROVED' }]);

function application(overrides = {}) {
  return {
    id: randomUUID(), applyStatus: 1, auditStatus: 0, feishuStatus: 'PENDING',
    feishuInstanceCode: 'instance-' + randomUUID(),
    updatedAt: new Date('2026-01-01'), createdAt: new Date('2026-01-01'),
    parkCode: null,
    applyPayload: {
      subsystem_id: 'recMain', subsystem_ref: { source: 'base', id: 'recMain', projectIds: ['recProject'] },
      pro_name: '正式子系统', park_code: '', extension_projects: [],
    },
    ...overrides,
  };
}

function database(initial) {
  const rows = {
    dly_license_apply: structuredClone(Array.isArray(initial) ? initial : [initial]),
    dly_license_flow_log: [],
  };
  const matches = (row, predicate) => {
    if (!predicate) return true;
    const { sql, params } = dialect.sqlToQuery(predicate);
    if (sql.includes("IN ('', 'in_progress', 'failed', 'partial')")) {
      const state = row.applyPayload?.parkcode_backfill?.status ?? '';
      return (row.applyStatus === 1 && row.feishuStatus === 'PENDING') ||
        (row.feishuStatus === 'APPROVED' && row.feishuInstanceCode && ['', 'in_progress', 'failed', 'partial'].includes(state));
    }
    for (const match of sql.matchAll(/"dly_license_apply"\."([^"]+)"\s*(?:=|IS NOT DISTINCT FROM)\s*\$(\d+)/g)) {
      if (row[camel(match[1])] !== params[Number(match[2]) - 1]) return false;
    }
    return true;
  };
  const db = {
    rows,
    select: projection => ({
      from: table => {
        let predicate, count = Infinity, ordered = false, offset = 0;
        const query = {
          where: value => { predicate = value; return query; },
          limit: value => { count = value; return query; },
          offset: value => { offset = value; return query; },
          orderBy: () => { ordered = true; return query; },
          for: () => query,
          then: (resolve, reject) => Promise.resolve().then(() => {
            let values = rows[getTableName(table)].filter(row => matches(row, predicate));
            if (ordered) values = [...values].sort((left, right) => {
              const at = row => Date.parse(row.applyPayload?.parkcode_backfill?.lastAttemptAt || row.updatedAt || row.createdAt || 0);
              return at(left) - at(right) || left.id.localeCompare(right.id);
            });
            return values.slice(offset, offset + count).map(row => projection
              ? Object.fromEntries(Object.entries(projection).map(([name, column]) => [name, row[camel(column.name)]]))
              : structuredClone(row));
          }).then(resolve, reject),
        };
        return query;
      },
    }),
    update: table => ({
      set: patch => ({
        where: predicate => {
          const run = () => rows[getTableName(table)].filter(row => matches(row, predicate))
            .map(row => { Object.assign(row, structuredClone(patch)); return structuredClone(row); });
          return { returning: async () => run(), then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject) };
        },
      }),
    }),
    insert: table => ({
      values: value => Promise.resolve().then(() => rows[getTableName(table)].push(structuredClone(value))),
    }),
    execute: async () => [],
    transaction: async action => action(db),
  };
  return db;
}

function fixture(initial, answer, options = {}) {
  const db = database(initial);
  const writes = [];
  const targets = { recMain: '' };
  const base = {
    async writeApprovedSubsystemParkCode(id, value) {
      writes.push({ id, value });
      const previous = targets[id] || '';
      if (previous && previous !== value) return { result: 'conflict', previous, row: null };
      targets[id] = value;
      return { result: previous ? 'already' : 'written', previous, row: null };
    },
  };
  const parkCodes = options.parkCodes || new LicenseParkCodeBackfillService(db, base);
  const service = new LicenseApprovalService(db, {}, undefined, parkCodes);
  return { db, writes, targets, parkCodes, service, answer };
}

async function withApi(answer, action) {
  const original = lark.callLarkJson;
  lark.callLarkJson = async (_metadata, callback) => {
    const client = { approval: { v4: { instance: { get: async request => ({
      code: 0, data: typeof answer === 'function' ? await answer(request) : answer,
    }) } } } };
    return callback(client);
  };
  try { return await action(); } finally { lark.callLarkJson = original; }
}

test('pending approval does not write a formal subsystem code', async () => {
  const row = application();
  const f = fixture(row);
  await withApi({ status: 'PENDING', form }, () => f.service.syncInstance(row.id));
  assert.deepEqual(f.writes, []);
  assert.equal(f.db.rows.dly_license_apply[0].feishuStatus, 'PENDING');
});

test('approval transition triggers actual backfill and leaves the license pending issuance', async () => {
  const row = application();
  const f = fixture(row);
  await withApi({ status: 'APPROVED', form }, () => f.service.syncInstance(row.id));
  const saved = f.db.rows.dly_license_apply[0];
  assert.equal(saved.feishuStatus, 'APPROVED');
  assert.equal(saved.applyStatus, 1);
  assert.equal(saved.auditStatus, 3);
  assert.equal(saved.parkCode, 'PARK-APPROVED');
  assert.equal(saved.applyPayload.parkcode_backfill.status, 'completed');
  assert.deepEqual(f.writes, [{ id: 'recMain', value: 'PARK-APPROVED' }]);
});

test('unchanged approved status still compensates previously failed backfill', async () => {
  const row = application({ feishuStatus: 'APPROVED' });
  row.applyPayload.parkcode_backfill = { version: 1, instanceCode: row.feishuInstanceCode, status: 'failed' };
  const f = fixture(row);
  await withApi({ status: 'APPROVED', form }, () => f.service.syncInstance(row.id));
  assert.equal(f.db.rows.dly_license_apply[0].parkCode, 'PARK-APPROVED');
  assert.equal(f.db.rows.dly_license_apply[0].applyPayload.parkcode_backfill.status, 'completed');
});

test('a changed instance during the API request must not write a formal target', async () => {
  const row = application({ feishuStatus: 'APPROVED' });
  const f = fixture(row);
  await withApi(() => {
    f.db.rows.dly_license_apply[0].feishuInstanceCode = 'new-instance';
    return { status: 'APPROVED', form };
  }, async () => { await f.service.syncInstance(row.id).catch(() => undefined); });
  assert.deepEqual(f.writes, [], 'stale instance wrote a formal Base target before its local stale check');
  assert.equal(f.db.rows.dly_license_apply[0].feishuInstanceCode, 'new-instance');
});

for (const applyStatus of [3, 6]) {
  test(`terminal local state ${applyStatus} is not reopened by a delayed approval response`, async () => {
    const row = application({ applyStatus, auditStatus: 7, feishuStatus: 'APPROVED' });
    const f = fixture(row);
    await withApi({ status: 'REJECTED', form }, () => f.service.syncInstance(row.id));
    assert.equal(f.db.rows.dly_license_apply[0].applyStatus, applyStatus);
    assert.equal(f.db.rows.dly_license_apply[0].auditStatus, 7);
  });
}

for (const status of ['missing', 'conflict', 'blocked']) {
  test(`explicit sync retries approved ${status} work after its source is corrected`, async () => {
    const row = application({ feishuStatus: 'APPROVED' });
    row.applyPayload.parkcode_backfill = { version: 1, instanceCode: row.feishuInstanceCode, status };
    const f = fixture(row);
    await withApi({ status: 'APPROVED', form }, () => f.service.syncInstance(row.id, { forceBackfill: true }));
    assert.equal(f.db.rows.dly_license_apply[0].applyPayload.parkcode_backfill.status, 'completed');
    assert.equal(f.db.rows.dly_license_apply[0].parkCode, 'PARK-APPROVED');
  });
}

test('batch compensation advances beyond persistent failures to later pending work', async () => {
  const first = application({ feishuStatus: 'APPROVED' });
  const second = application({ feishuStatus: 'APPROVED' });
  const last = application();
  const calls = [];
  let db;
  const parkCodes = {
    requiresAutomaticWork: () => true,
    async processApproved(row) {
      calls.push(row.id);
      const stored = db.rows.dly_license_apply.find(item => item.id === row.id);
      stored.updatedAt = new Date();
      stored.applyPayload.parkcode_backfill = {
        version: 1, instanceCode: row.feishuInstanceCode,
        status: 'failed', lastAttemptAt: new Date().toISOString(),
      };
    },
  };
  const f = fixture([first, second, last], undefined, { parkCodes });
  db = f.db;
  await withApi({ status: 'APPROVED', form }, async () => {
    await f.service.syncPending(2);
    await f.service.syncPending(2);
  });
  assert.ok(calls.includes(last.id), 'persistent failed rows permanently starve later approval requests');
});

test('unchanged pending approvals rotate so later applicants still receive automatic status checks', async () => {
  const applications = [application(), application(), application()];
  const f = fixture(applications);
  const checked = [];
  await withApi(request => {
    checked.push(request.path.instance_id);
    return { status: 'PENDING', form };
  }, async () => {
    await f.service.syncPending(2);
    await f.service.syncPending(2);
  });
  assert.equal(new Set(checked).size, 3,
    'a full batch of unchanged pending approvals permanently starves later applicants');
  assert.deepEqual(f.writes, []);
});
