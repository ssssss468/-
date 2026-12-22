require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function compile(file, requireOverride) {
  const m = new Module(file, module);
  m.paths = module.paths;
  m.require = requireOverride ?? (name => require(name));
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true },
  }).outputText, file);
  return m.exports;
}

const ticketActionsFile = path.resolve(__dirname, '../shared/delivery-source/ticket-actions.ts');
const ticketActions = compile(ticketActionsFile, name => (
  name === './delivery-fields' ? { readDeliveryFieldValues: value => value } : require(name)
));
const ticketEditPermissionsFile = path.resolve(__dirname, '../shared/delivery-source/ticket-edit-permissions.ts');
const ticketEditPermissions = compile(ticketEditPermissionsFile, name => (
  name === './ticket-actions' ? ticketActions : require(name)
));

const file = path.resolve(__dirname, '../server/modules/delivery/legacy/modules/ticket/delivery-fields.controller.ts');
let externalDebugging = false;
const { DeliveryFieldsController } = compile(file, name => {
  if (name.endsWith('/delivery-fields')) return { readDeliveryFieldValues: value => value };
  if (name === '@shared/delivery-source/ticket-actions') return ticketActions;
  if (name === '@shared/delivery-source/ticket-edit-permissions') return ticketEditPermissions;
  if (name === './external-debug-ticket') return { isExternalDebugTicketById: async () => externalDebugging };
  if (name.startsWith('.')) return new Proxy({}, { get: () => class {} });
  return require(name);
});

function fixture({ staffId = null, staffType = null, status = 'pending_dispatch', dispatchMode = 'onsite', permissions = [] } = {}) {
  const row = { ticketType: 'delivery', needConstruction: true, currentNode: 'construction',
    dispatchMode, status, projectId: null, deliveryFields: {} };
  const permission = {
    resolveStaffIdByUserId: async () => staffId,
    permissionsForStaff: async () => new Set(permissions),
    staffType: async () => staffType,
  };
  const db = { select: () => ({ from: () => ({ where: () => ({ limit: async () => [row] }) }) }) };
  return new DeliveryFieldsController({}, {}, {}, {}, permission, db);
}

for (const role of ['aiservice_admin', 'delivery_manager']) {
  test(role + ' PC 详情外派与内部调试工单均可调试派单', async () => {
    externalDebugging = true;
    const external = await fixture().actionsFor('order', { userContext: { userId: 'admin', roles: [role] } });
    assert(external.includes('construction:review'));
    assert(external.includes('construction:transfer'));
    assert(external.includes('debugging:transfer'));
    externalDebugging = false;
    const internal = await fixture().actionsFor('order', { userContext: { userId: 'admin', roles: [role] } });
    assert(internal.includes('construction:review'));
    assert(internal.includes('construction:transfer'));
    assert(internal.includes('debugging:transfer'));
  });
}

test('施工组内部人员四按钮均可见，外部调试审核按外派调试显示', async () => {
  const acting = { staffId: 'group', staffType: 'internal_engineer', status: 'pending_construction',
    permissions: ['delivery_construction:review', 'delivery_construction:transfer', 'delivery_debugging:external_review', 'delivery_debugging:transfer'] };
  externalDebugging = true;
  const external = await fixture(acting).actionsFor('order', { userContext: { userId: 'group-user', roles: [] } });
  assert(external.includes('construction:review'));
  assert(external.includes('debugging:review'));
  assert(external.includes('construction:transfer'));
  assert(external.includes('debugging:transfer'));
  externalDebugging = false;
  const internal = await fixture(acting).actionsFor('order', { userContext: { userId: 'group-user', roles: [] } });
  assert(!internal.includes('debugging:review'));
  assert(internal.includes('debugging:transfer'));
});

test('项目负责人只在内部调试工单显示调试派单，内部调试人员显示调试派单', async () => {
  const rowFields = { projectManagerStaffId: 'pm', debugStaffId: 'debugger' };
  const base = { ticketType: 'delivery', needConstruction: true, dispatchMode: 'onsite', status: 'pending_debugging', projectId: null, deliveryFields: rowFields };
  const manager = { manager: false, internal: true, staffId: 'pm', permissions: new Set() };
  assert.equal(ticketActions.deliveryProviderButtons(base, manager, false).debuggingTransfer, true);
  assert.equal(ticketActions.deliveryProviderButtons(base, manager, true).debuggingTransfer, false);
  assert.equal(ticketActions.deliveryProviderButtons(base, manager, false).constructionReview, false);
  const debuggerActor = { manager: false, internal: true, staffId: 'debugger', permissions: new Set() };
  assert.equal(ticketActions.deliveryProviderButtons(base, debuggerActor, false).debuggingTransfer, true);
  const outsider = { manager: false, internal: true, staffId: 'other', permissions: new Set() };
  assert.equal(ticketActions.deliveryProviderButtons(base, outsider, false).debuggingTransfer, false);
  const externalStaff = { manager: false, internal: false, staffId: 'debugger', permissions: new Set() };
  assert.deepEqual(ticketActions.deliveryProviderButtons(base, externalStaff, false), {
    constructionReview: false, externalDebugReview: false, constructionTransfer: false, debuggingTransfer: false,
  });
});

test('已完成工单 PC 详情保留派单按钮（点击提示原因），普通无权限用户不可派单', async () => {
  const service = fixture({ status: 'completed' });
  const actions = await service.actionsFor('order', { userContext: { userId: 'admin', roles: ['aiservice_admin'] } });
  assert(actions.includes('construction:transfer'));
  assert(actions.includes('debugging:transfer'));
  assert(!actions.includes('construction:review'));
  await assert.rejects(fixture().actionsFor('order', { userContext: { userId: 'viewer', roles: [] } }), /无权查看/);
});
