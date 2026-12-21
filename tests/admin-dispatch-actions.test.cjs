require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const file = path.resolve(__dirname, '../server/modules/delivery/legacy/modules/ticket/delivery-fields.controller.ts');
const m = new Module(file, module);
m.paths = module.paths;
m.require = name => {
  if (name.endsWith('/delivery-fields')) return { readDeliveryFieldValues: value => value };
  if (name === './external-debug-ticket') return { isExternalDebugTicketById: async () => false };
  if (name.startsWith('.')) return new Proxy({}, { get: () => class {} });
  return require(name);
};
m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true },
}).outputText, file);
const { DeliveryFieldsController } = m.exports;

function fixture({ staffId = null, staffType = null, status = 'pending_dispatch', permissions = [] } = {}) {
  const row = { ticketType: 'delivery', needConstruction: true, currentNode: 'construction',
    dispatchMode: 'onsite', status, deliveryFields: {} };
  const permission = {
    resolveStaffIdByUserId: async () => staffId,
    permissionsForStaff: async () => new Set(permissions),
    staffType: async () => staffType,
  };
  const db = { select: () => ({ from: () => ({ where: () => ({ limit: async () => [row] }) }) }) };
  return new DeliveryFieldsController({}, {}, {}, {}, permission, db);
}
for (const role of ['aiservice_admin', 'delivery_manager']) {
  test(role + ' 无需执行人员档案即可取得施工和调试派单操作', async () => {
    const service = fixture();
    const actions = await service.actionsFor('order', { userContext: { userId: 'admin', roles: [role] } });
    assert(actions.includes('construction:transfer'));
    assert(actions.includes('debugging:transfer'));
  });
}
test('管理员仍受工单状态约束，普通无权限用户不可派单', async () => {
  const service = fixture({ status: 'completed' });
  const actions = await service.actionsFor('order', { userContext: { userId: 'admin', roles: ['aiservice_admin'] } });
  assert(!actions.includes('construction:transfer'));
  assert(!actions.includes('debugging:transfer'));
  await assert.rejects(fixture().actionsFor('order', { userContext: { userId: 'viewer', roles: [] } }), /无权查看/);
});
