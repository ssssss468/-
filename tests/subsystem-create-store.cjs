const { PgDialect } = require('drizzle-orm/pg-core');
const clone = value => structuredClone(value);
const dialect = new PgDialect();

// Isolated substitutes keep real service decisions and Drizzle predicates in use.
function createDatabase() {
  const rows = new Map();
  let tail = Promise.resolve();
  const database = {
    rows,
    execute: async statement => {
      const query = dialect.sqlToQuery(statement).sql;
      // Runtime DataPaaS tries JSON.parse on PostgreSQL void. The production
      // advisory lock must retain its lock but expose a supported text value.
      if (query.includes('pg_advisory_xact_lock') && !query.includes('::text'))
        throw new SyntaxError('Unexpected end of JSON input for PostgreSQL void');
      return [];
    },
    select: () => ({
      from: () => ({
        where: predicate => {
          const keys = dialect.sqlToQuery(predicate).params;
          const found = () => keys.flatMap(key => rows.has(key) ? [clone(rows.get(key))] : []);
          return { limit: async count => found().slice(0, count), then: (resolve, reject) => Promise.resolve(found()).then(resolve, reject) };
        },
      }),
    }),
    insert: () => ({
      values: input => {
        const commit = updates => {
          for (const item of Array.isArray(input) ? input : [input]) {
            if (!rows.has(item.paramKey)) rows.set(item.paramKey, clone(item));
            else if (updates) rows.set(item.paramKey, { ...rows.get(item.paramKey), ...clone(updates) });
            else throw Error('duplicate key');
          }
        };
        return {
          then: (resolve, reject) => Promise.resolve().then(() => commit()).then(resolve, reject),
          onConflictDoUpdate: async ({ set }) => commit(set),
        };
      },
    }),
    update: () => ({
      set: input => ({
        where: async predicate => {
          const key = dialect.sqlToQuery(predicate).params[0];
          if (rows.has(key)) rows.set(key, { ...rows.get(key), ...clone(input) });
        },
      }),
    }),
  };
  database.transaction = async run => {
    let release;
    const previous = tail;
    tail = new Promise(resolve => { release = resolve; });
    await previous;
    const before = clone([...rows]);
    try { return await run(database); }
    catch (error) { rows.clear(); for (const [key, row] of before) rows.set(key, row); throw error; }
    finally { release(); }
  };
  return database;
}
function createBase() {
  const rows = new Map(), calls = [];
  rows.set('recProject', {
    record_id: 'recProject',
    fields: {
      项目名称: '隔离项目', 项目编号: 'PRJ-001', 演示数据: false,
      详细地址: '隔离项目地址', 签到经度: 113.264, 签到纬度: 23.132,
    },
  });
  let failAfterWrite = false, serial = 0;
  const base = {
    rows, calls, reads: { invalidateArchives: async () => {} },
    assertSubsystemCreateSchema: async () => {},
    get: async (_key, id) => clone(rows.get(id)),
    batchGet: async (_key, ids) => ids.map(id => clone(rows.get(id))).filter(Boolean),
    search: async (key, fields, filter) => {
      calls.push({ operation: 'search', key, fields, filter });
      if (key === 'projects') return { items: [clone(rows.get('recProject'))], has_more: false };
      const number = filter.conditions.find(condition => condition.field_name === '子系统编号')?.value[0];
      const search = filter.children?.[0]?.conditions?.[0]?.value?.[0];
      return { items: [...rows.values()].filter(row => row.record_id !== 'recProject' &&
        (!number || row.fields['子系统编号'] === number) &&
        (!search || Object.values(row.fields).some(value => String(value).includes(search)))).map(clone),
      has_more: false, total: [...rows.keys()].filter(id => id !== 'recProject').length };
    },
    createOfficialSubsystem: async (fields, requestId) => {
      calls.push({ operation: 'create', fields: clone(fields), requestId });
      const row = { record_id: 'recCreated' + (++serial), fields: clone(fields) };
      rows.set(row.record_id, row);
      if (failAfterWrite) { failAfterWrite = false; throw Error('external response lost'); }
      return clone(row);
    },
    updateOfficialSubsystem: async (id, values) => {
      calls.push({ operation: 'update', id, values: clone(values) });
      const row = rows.get(id);
      if (!row) throw Error('missing subsystem');
      Object.assign(row.fields, clone(values));
      return clone(row);
    },
    deleteOfficialSubsystem: async id => {
      calls.push({ operation: 'delete', id });
      rows.delete(id);
    },
    loseNextResponse: () => { failAfterWrite = true; },
  };
  return base;
}
module.exports = { createDatabase, createBase };
