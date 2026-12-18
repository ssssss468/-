require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createHmac } = require('node:crypto');
const { CustomerProjectContacts } = require('../dist/server/modules/work-orders/customer-project-contacts');
const { CustomerAccess } = require('../dist/server/modules/work-orders/customer-access');

function row(record_id, fields) {
  return { record_id, fields };
}

function fixture() {
  const contacts = [row('recAdmin', { 姓名: '管理员', 电话: '13800138001', 状态: '有效' })];
  const projects = [row('recA', { 项目名称: '甲项目' }), row('recB', { 项目名称: '乙项目' })];
  const contactRelations = [
    row('recAdminA', { 所属项目: ['recA'], 联系人: ['recAdmin'], 关系确认状态: '有效', 允许提单: true, 客户项目管理员: true }),
  ];
  const tables = { contacts, projects, contactRelations };
  const base = {
    get: async (key, id) => tables[key].find((item) => item.record_id === id),
    batchGet: async (key, ids) => tables[key].filter((item) => ids.includes(item.record_id)),
    search: async (key, _fields, filter) => ({
      items: tables[key].filter((item) => filter.conditions.every(({ field_name, operator, value }) =>
        operator === 'contains' ? item.fields[field_name]?.includes(value[0]) : item.fields[field_name] === value[0])),
    }),
    write: async (key, fields, id) => {
      if (id) {
        const item = await base.get(key, id);
        Object.assign(item.fields, fields);
        return item;
      }
      const item = row('rec' + key + tables[key].length, fields);
      tables[key].push(item);
      return item;
    },
  };
  const db = { transaction: async (operation) => operation({ execute: async () => [{ acquired: true }] }) };
  return { manager: new CustomerProjectContacts(base, db), contacts, contactRelations };
}

test('项目管理员只可管理本项目的提单联系人，停用只修改关系权限', async (t) => {
  const previous = process.env.AISERVICE_WORK_MODE;
  process.env.AISERVICE_WORK_MODE = 'production';
  t.after(() => { if (previous === undefined) delete process.env.AISERVICE_WORK_MODE; else process.env.AISERVICE_WORK_MODE = previous; });
  const { manager, contacts, contactRelations } = fixture();
  const admin = { id: 'recAdmin' };
  assert.deepEqual((await manager.projects(admin)).map((project) => project.id), ['recA']);
  await assert.rejects(manager.contacts(admin, 'recB'), { status: 403 });
  await assert.rejects(manager.add({ id: 'recOther' }, 'recA', '测试', '13800138002'), { status: 403 });
  const first = await manager.add(admin, 'recA', '现场联系人', '13800138002');
  assert.deepEqual(await manager.add(admin, 'recA', '现场联系人', '13800138002'), first);
  assert.deepEqual(await manager.contacts(admin, 'recA'),
    [{ id: first.id, name: '现场联系人', maskedPhone: '138****8002', enabled: true }]);
  const other = row('recOtherRelation', { 所属项目: ['recB'], 联系人: [contacts[1].record_id], 允许提单: true, 关系确认状态: '有效' });
  contactRelations.push(other);
  await assert.rejects(manager.update(admin, 'recA', other.record_id, '改动', false), { status: 404 });
  await assert.rejects(manager.update(admin, 'recA', 'recAdminA', '改动', false), { status: 404 });
  await manager.update(admin, 'recA', first.id, '现场报修人', false);
  assert.equal((await manager.contacts(admin, 'recA'))[0].enabled, false);
  assert.equal(contacts[1].fields.状态, '有效');
  assert.equal(contacts[1].fields.姓名, '现场联系人');
  assert.equal(other.fields.允许提单, true);
  await manager.update(admin, 'recA', first.id, '现场报修人', true);
  assert.equal((await manager.contacts(admin, 'recA'))[0].enabled, true);
  contactRelations[0].fields.客户项目管理员 = false;
  await assert.rejects(manager.update(admin, 'recA', first.id, '改动', false), { status: 403 });
});

test('无可提单项目时，客户的本人历史工单仍提供登录资格', async (t) => {
  const secret = 'test-session-secret-with-more-than-32-characters';
  const names = ['AISERVICE_WORK_MODE', 'AISERVICE_CUSTOMER_SESSION_SECRET'];
  const previous = names.map((name) => process.env[name]);
  process.env.AISERVICE_WORK_MODE = 'production';
  process.env.AISERVICE_CUSTOMER_SESSION_SECRET = secret;
  t.after(() => names.forEach((name, index) => {
    if (previous[index] === undefined) delete process.env[name];
    else process.env[name] = previous[index];
  }));
  const customer = { id: 'recCustomer', phone: '13800138003', name: '测试客户' };
  const data = Buffer.from(JSON.stringify({ ...customer, aud: 'bridge', expiry: Date.now() + 60000 })).toString('base64url');
  const signed = data + '.' + createHmac('sha256', secret).update(data).digest('base64url');
  let owner = customer.id;
  const directory = { customer: async () => customer, projects: async () => [], verifyReportTarget: async () => false };
  const access = new CustomerAccess(directory, {}, { list: async () => [{ customerId: owner }] }, { projects: async () => [] });
  const identity = await access.fromSession(signed, 'bridge');
  assert.equal(identity.id, customer.id);
  assert.deepEqual(await directory.projects(identity), []);
  assert.equal(await directory.verifyReportTarget(identity, 'recPreviousProject'), false);
  owner = 'recSomeoneElse';
  await assert.rejects(access.fromSession(signed, 'bridge'), { status: 401 });
});
