require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const dialect = new PgDialect();
test('授权新建及重提使用可序列化的事务锁结果，保留幂等键和编号锁', async () => {
  for (const kind of ['new', 'idempotent', 'resubmit']) {
    const locks = [];
    const stop = Error('reached protected write boundary');
    const rows = [];
    const selection = () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) });
    const db = {
      select: selection,
      execute: async statement => {
        const query = dialect.sqlToQuery(statement);
        assert.match(query.sql, /pg_advisory_xact_lock/);
        assert.match(query.sql, /::text AS locked/i, '生产驱动不能序列化PostgreSQL void结果');
        locks.push(query);
        return [{ locked: '' }];
      },
      transaction: async action => action(db),
    };
    const service = new LicenseController(db,
      { preflight: async () => ({ missing: [], errors: [], fields: [] }) },
      undefined, { verify: async files => files },
      { resolveServiceCompany: async name => name },
      { searchCurrent: async () => ({ phone: '13800000000', departmentName: '产品部', departments: ['od-fixture'] }) });
    service.checkedSources = async payload => ({payload, legacyId:'fixture-system'});
    service.nextLicenseCode = async () => { throw stop; };
    const payload = {
      apply_type:0, software_type:0, seller_user:'测试销售', pro_name:'测试子系统',
      related_project_id:'fixture-project', software_system:'停车收费系统',
      subsystem_id:'fixture-system', service_company:'真实单位',
      contract_code:'FIXTURE-CONTRACT', resign_type:0, mac_addr:'00:11:22:33:44:55',
      expire_time:-1, equipment_brand:1,
      ...(kind === 'idempotent' ? {request_id:'fixture-request-123456789'} : {}),
      ...(kind === 'resubmit' ? {id:'fixture-application'} : {}),
    };
    await assert.rejects(service.submit(payload, {userContext:{userId:'fixture-user',userName:'隔离申请人'}}),
      error => kind === 'resubmit' ? error.message === '授权申请不存在' : error === stop);
    assert.equal(locks.length, kind === 'idempotent' ? 2 : 1);
    const keys = locks.flatMap(lock => lock.params);
    if (kind === 'idempotent') assert.ok(keys.includes('license-submit:fixture-user:fixture-request-123456789'));
    if (kind === 'resubmit') assert.ok(keys.includes('license-application:fixture-application'));
  }
});
