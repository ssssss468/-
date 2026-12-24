require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { licenseAuthorizationError } = require('../shared/delivery-source/license-authorization.ts');

const owner = 'real-user-fixture';
const req = { userContext: { userId: owner, userName: '办理人夹具' } };
const file = {
  name: '授权文件.lic', size: 12,
  url: 'https://storage.example.test/untrusted-display-url',
  filePath: 'software-licenses/real-user-fixture/license.lic',
};
function database(seed = []) {
  const tables = { dly_license_apply: structuredClone(seed), dly_license_flow_log: [] };
  const dialect = new PgDialect();
  let queue = Promise.resolve();
  let locks = 0;
  const camel = value => value.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
  const matches = (row, predicate) => {
    if (!predicate) return true;
    const query = dialect.sqlToQuery(predicate);
    if (query.sql.includes("->>'request_id'"))
      return row.createdBy === query.params[0] && row.applyPayload.request_id === query.params[1];
    if (query.sql.includes('LIKE')) return row.licenseCode.startsWith(String(query.params[0]).replace(/%$/, ''));
    for (const match of query.sql.matchAll(/"(id|apply_status|feishu_status|feishu_instance_code)"\s*=\s*\$(\d+)/g))
      if (row[camel(match[1])] !== query.params[Number(match[2]) - 1]) return false;
    return true;
  };
  const db = {
    tables,
    get locks() { return locks; },
    execute: async () => { locks++; },
    select: projection => ({ from: table => {
      let predicate;
      let ordered = false;
      let max = Infinity;
      const query = {
        where: value => { predicate = value; return query; },
        orderBy: () => { ordered = true; return query; },
        limit: value => { max = value; return query; },
        then: (resolve, reject) => Promise.resolve().then(() => {
          let values = tables[getTableName(table)].filter(row => matches(row, predicate));
          if (ordered) values = values.slice().sort((a, b) => b.licenseCode.localeCompare(a.licenseCode));
          return values.slice(0, max).map(row => projection
            ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, row[camel(column.name)]]))
            : structuredClone(row));
        }).then(resolve, reject),
      };
      return query;
    } }),
    insert: table => ({ values: input => {
      let saved;
      const run = () => {
        if (saved) return saved;
        const name = getTableName(table);
        const row = { id: randomUUID(), ...structuredClone(input) };
        if (name === 'dly_license_apply' && tables[name].some(item => item.licenseCode === row.licenseCode))
          throw Error('duplicate license code');
        tables[name].push(row);
        saved = [structuredClone(row)];
        return saved;
      };
      return { returning: async () => run(), then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject) };
    } }),
    update: table => ({ set: patch => ({ where: predicate => {
      const run = () => {
        const rows = tables[getTableName(table)].filter(row => matches(row, predicate));
        rows.forEach(row => Object.assign(row, structuredClone(patch)));
        return rows.map(row => structuredClone(row));
      };
      return { returning: async () => run(), then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject) };
    } }) }),
    transaction: operation => {
      const next = queue.then(async () => {
        const before = structuredClone(tables);
        try { return await operation(db); }
        catch (error) { Object.assign(tables, before); throw error; }
      });
      queue = next.catch(() => {});
      return next;
    },
  };
  return db;
}
const common = {
  apply_type: 0, software_type: 0, service_company: '测试服务单位', seller_user: '真实销售夹具', pro_name: '正式子系统夹具',
  related_project_id: 'recProjectFixture', software_system: '停车收费系统',
  subsystem_id: 'recSourceFixture', contract_code: 'CONTRACT-FIXTURE',
  resign_type: 0, mac_addr: '00:11:22:33:44:55', expire_time: -1, equipment_brand: 1,
};
function controller(db) {
  const approval = {
    preflight: async () => ({ missing: [], errors: [] }),
    syncInstance: async () => ({ changed: false }),
    createInstance: async id => {
      const row = db.tables.dly_license_apply.find(item => item.id === id);
      Object.assign(row, { feishuInstanceCode: 'instance-fixture-' + id, feishuStatus: 'PENDING', applyStatus: 1 });
    },
    appendLog: async () => {},
  };
  const files = { verify: async items => items?.map(item => ({ ...item, url: 'https://storage.example.test/verified.lic' })) };
  const source = { contractFields: async () => ({ seller_user: common.seller_user }), resolve: async payload => ({ legacyId: null, payload }) };
  return new LicenseController(db, approval, source, files, { resolveServiceCompany: async value => value.trim() },
    { searchCurrent: async () => ({ phone: '13800000000', departmentName: '产品部', departments: ['od-fixture'] }) });
}
async function main() {
  const db = database();
  const api = controller(db);
  const requestId = randomUUID();
  const submitted = {
    ...common, request_id: requestId, activation_code: 'injected-result',
    authorization_result: { files: [file] }, launch_time: ['injected-date'],
  };
  const [a, b] = await Promise.all([api.submit(submitted, req), api.submit(submitted, req)]);
  assert.equal(a.data.id, b.data.id);
  assert.equal(db.tables.dly_license_apply.length, 1);
  assert(db.locks >= 2);
  const payload = db.tables.dly_license_apply[0].applyPayload;
  assert.equal(payload.activation_code, undefined);
  assert.equal(payload.authorization_result, undefined);
  assert.equal(payload.launch_time, undefined);
  const [other] = await Promise.all([api.submit({ ...common, request_id: randomUUID() }, req)]);
  assert.notEqual(other.data.license_code, a.data.license_code);
  const row = db.tables.dly_license_apply[0];
  await assert.rejects(api.audit({ id: row.id, is_agree: true }, req), /飞书审批/);
  await assert.rejects(api.authorizationResult({ id: row.id, request_id: randomUUID(), file_list: [file] }, req), /审批通过/);
  Object.assign(row, { feishuStatus: 'APPROVED', auditStatus: 3, applyStatus: 1 });
  const resultId = randomUUID();
  const resultBody = { id: row.id, request_id: resultId, file_list: [file], activation_code: 'actual-tool-result' };
  await api.authorizationResult(resultBody, req);
  assert.equal(row.applyStatus, 3);
  assert.equal(row.activationCode, 'actual-tool-result');
  assert.equal(row.applyPayload.authorization_result.files[0].url, 'https://storage.example.test/verified.lic');
  assert.equal(db.tables.dly_license_flow_log.length, 1);
  await api.authorizationResult(resultBody, req);
  assert.equal(db.tables.dly_license_flow_log.length, 1);
  await assert.rejects(api.authorizationResult({ ...resultBody, request_id: randomUUID() }, req), /审批通过/);
  row.launchTime = '2026-01-01~2026-12-31';
  const detail = await api.detail({ id: row.id });
  assert.deepEqual(detail.data.license_data.launch_time, ['2026-01-01', '2026-12-31']);
  assert.equal(detail.data.license_data.activation_code, 'actual-tool-result');
  const rejected = db.tables.dly_license_apply.find(item => item.id === other.data.id);
  Object.assign(rejected, { applyStatus: 5, feishuStatus: 'REJECTED' });
  const changed = await api.submit({
    ...common, id: rejected.id, request_id: randomUUID(), mac_addr: 'AA:BB:CC:DD:EE:FF',
  }, req);
  assert.equal(changed.data.id, rejected.id);
  assert.equal(changed.data.license_code, rejected.licenseCode);
  assert.equal(db.tables.dly_license_apply.length, 2);
  assert.equal(rejected.applyPayload.mac_addr, 'AA:BB:CC:DD:EE:FF');
  assert.equal(rejected.applyStatus, 1);
  await assert.rejects(api.submit({
    ...common, id: rejected.id, request_id: randomUUID(),
  }, req), /已拒绝|已撤回/);
  await assert.rejects(api.submit({
    ...common, id: rejected.id, request_id: randomUUID(),
  }, { userContext: { userId: 'other-user', userName: '其他人' } }), /原申请人/);
  const channel = { channel_id: 'channel-1', channel_mac: 'mac-1' };
  assert.match(licenseAuthorizationError({ request_id: randomUUID(), channel_result: [] }, { channel_result: [channel] }, 0, 2), /每个/);
  assert.match(licenseAuthorizationError({ request_id: randomUUID(), channel_result: [{ ...channel, channel_mac: 'other', file_list: [file] }] }, { channel_result: [channel] }, 0, 2), /不一致/);
  assert.equal(licenseAuthorizationError({ request_id: randomUUID(), channel_result: [{ ...channel, file_list: [file] }] }, { channel_result: [channel] }, 0, 2), null);
  assert.equal(licenseAuthorizationError({ request_id: randomUUID(), file_list: [file] }, {}, 3, 2), null);
  assert.match(licenseAuthorizationError({ request_id: randomUUID() }, {}, 2, 0), /确认/);
  assert.equal(licenseAuthorizationError({ request_id: randomUUID(), confirm_opened: true }, {}, 2, 0), null);
  console.log('PASS license request deduplication, atomic codes, applicant result injection protection, approval gate, verified files, channel matching, platform confirmation and saved detail');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
