require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { LICENSE_APPLY_STATUS_OPTIONS, LICENSE_APPLY_TYPE_FILTER } = require('../shared/delivery-source/license.interface.ts');

function fixture(rows) {
  const dialect = new PgDialect();
  const queries = [];
  const database = {
    select(selection) {
      return { from() {
        let filtered = rows;
        const chain = {
          where(predicate) {
            const query = predicate ? dialect.sqlToQuery(predicate) : { sql: '', params: [] };
            queries.push(query);
            let index = 0;
            if (query.sql.includes('"apply_type_code" =')) {
              const type = query.params[index++];
              filtered = filtered.filter(row => row.applyTypeCode === type);
            }
            const inTypes = query.sql.match(/"apply_type_code" in \(([^)]+)\)/i);
            if (inTypes) {
              const types = query.params.slice(index, index + inTypes[1].split(',').length);
              index += types.length;
              filtered = filtered.filter(row => types.includes(row.applyTypeCode));
            }
            if (query.sql.includes('"apply_status" =')) {
              const status = query.params[index++];
              filtered = filtered.filter(row => row.applyStatus === status);
            }
            if (query.sql.includes('"_created_at" >=')) {
              const from = new Date(query.params[index++]);
              const to = new Date(query.params[index++]);
              assert.match(query.sql, /"_created_at" < /);
              filtered = filtered.filter(row => row.createdAt >= from && row.createdAt < to);
            }
            if (query.sql.includes('"_updated_at" >=')) {
              const from = new Date(query.params[index++]);
              const to = new Date(query.params[index++]);
              assert.match(query.sql, /"_updated_at" < /);
              filtered = filtered.filter(row => row.updatedAt >= from && row.updatedAt < to);
            }
            assert.equal(index, query.params.length);
            return selection ? Promise.resolve([{ count: filtered.length }]) : chain;
          },
          orderBy() {
            filtered = [...filtered].sort((a, b) => b.createdAt - a.createdAt);
            return chain;
          },
          limit(limit) {
            chain.pageLimit = limit;
            return chain;
          },
          offset(offset) {
            return Promise.resolve(filtered.slice(offset, offset + chain.pageLimit));
          },
        };
        return chain;
      } };
    },
  };
  return { controller: new LicenseController(database, {}), queries };
}

function row(id, date, type = 0, status = 0) {
  return { id, licenseCode: id, createdAt: new Date(date), applyTypeCode: type, applyStatus: status };
}

test('申请日期使用北京时间闭开区间，包含当日首末毫秒并且列表与总数条件一致', async () => {
  const { controller, queries } = fixture([
    row('before', '2026-12-15T15:59:59.999Z'),
    row('start', '2026-12-15T16:00:00.000Z'),
    row('end', '2026-12-16T15:59:59.999Z'),
    row('after', '2026-12-16T16:00:00.000Z'),
  ]);
  const result = await controller.list({ create_time: ['2026-12-16', '2026-12-16'] });
  assert.deepEqual(result.data.items.map(item => item.id), ['end', 'start']);
  assert.equal(result.data.total, 2);
  assert.deepEqual(queries[0], queries[1]);
  assert.deepEqual(queries[0].params.map(date => new Date(date).toISOString()),
    ['2026-12-15T16:00:00.000Z', '2026-12-16T16:00:00.000Z']);
});

test('跨月和闰日范围正确，服务器本地时区不会改变北京时间边界', async () => {
  const { controller } = fixture([
    row('leap', '2024-02-29T15:59:59.999Z'),
    row('march', '2024-03-01T15:59:59.999Z'),
    row('outside', '2024-03-01T16:00:00.000Z'),
  ]);
  const previous = process.env.TZ;
  try {
    for (const timezone of ['UTC', 'America/Los_Angeles', 'Asia/Shanghai']) {
      process.env.TZ = timezone;
      const result = await controller.list({ create_time: ['2024-02-29', '2024-03-01'] });
      assert.deepEqual(result.data.items.map(item => item.id), ['march', 'leap']);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('更新时间以北京时间过滤，申请日可以与更新日不同', async () => {
  const records = [
    { ...row('match', '2026-12-15T00:00:00Z'), updatedAt: new Date('2026-12-16T15:59:59.999Z') },
    { ...row('outside', '2026-12-15T00:00:00Z'), updatedAt: new Date('2026-12-16T16:00:00.000Z') },
  ];
  const { controller } = fixture(records);
  const result = await controller.list({ update_time: ['2026-12-16', '2026-12-16'] });
  assert.deepEqual(result.data.items.map(item => item.id), ['match']);
  assert.equal(result.data.total, 1);
});

test('历史申请按正式子系统档案分组，即使旧版子系统 ID 为空', async () => {
  const dialect = new PgDialect();
  const reference = { source: 'base', id: 'recExample' };
  const anchor = { ...row('anchor', '2026-12-15T00:00:00Z'), subsystemId: null,
    applyPayload: { subsystem_ref: { ...reference, projectIds: ['recProject'] } } };
  const queries = [];
  const database = { select: () => ({ from: () => ({ where(predicate) {
    queries.push(dialect.sqlToQuery(predicate));
    return { limit: async () => [anchor], orderBy: async () => [anchor] };
  } }) }) };
  const controller = new LicenseController(database, {});
  const result = await controller.history({ id: anchor.id, apply_type: 0, apply_status: 3 });
  assert.match(queries[1].sql, /'subsystem_ref' @>/);
  assert.deepEqual(queries[1].params, [JSON.stringify(reference), 0, 3]);
  assert.equal(result.data.total, 1);
});

test('无日期仍兼容旧调用，非法或倒置范围明确报400且不执行查询', async () => {
  const { controller, queries } = fixture([row('existing', '2026-01-01T00:00:00Z')]);
  for (const body of [{}, { create_time: [] }, { create_time: null }]) {
    assert.equal((await controller.list(body)).data.total, 1);
  }
  const before = queries.length;
  const invalid = [
    ['2026-12-16'], ['2026-12-16', '2026-12-15'], ['2026-02-29', '2026-03-01'],
    ['2026-02-30', '2026-03-01'], ['2026-13-01', '2026-13-02'], ['', ''],
    ['2026-12-16T00:00:00Z', '2026-12-17'], [1, '2026-12-17'],
    ['Tue, 15 Dec 2026 16:00:00 GMT', '2026-12-17'], '2026-12-16',
  ];
  for (const range of invalid) {
    await assert.rejects(controller.list({ create_time: range }), error => error.getStatus() === 400);
  }
  assert.equal(queries.length, before);
});

test('申请类型、撤回状态和日期共同过滤，服务端分页与总数保留', async () => {
  const records = Array.from({ length: 55 }, (_, index) =>
    row(`withdrawn-${index}`, `2026-12-16T0${index % 9}:00:00Z`, 3, 6));
  records.push(row('other-type', '2026-12-16T00:00:00Z', 0, 6));
  records.push(row('other-status', '2026-12-16T00:00:00Z', 3, 5));
  const { controller } = fixture(records);
  const result = await controller.list({
    apply_type: 3, apply_status: 6, create_time: ['2026-12-16', '2026-12-16'], page: 2, page_size: 50,
  });
  assert.equal(result.data.total, 55);
  assert.equal(result.data.items.length, 5);
  assert(result.data.items.every(item => item.apply_type === '开放平台接口申请' && item.apply_status === '撤回'));
  assert.equal((await controller.list({ apply_type: -1, apply_status: -1 })).data.total, 57);
  assert.deepEqual(LICENSE_APPLY_TYPE_FILTER.map(option => option.id), [0, 1, 2, 3]);
  assert(LICENSE_APPLY_STATUS_OPTIONS.some(option => option.label === '撤回' && option.value === 6));
});
