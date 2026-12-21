const test = require('node:test');
const assert = require('node:assert/strict');

const { deliveryTicketActions } = require('../dist/shared/delivery-source/ticket-actions');
const { mobileTasks } = require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks');

const baseRow = {
  ticketType: 'delivery',
  needConstruction: true,
  dispatchMode: 'onsite',
  currentNode: 'construction',
  status: 'pending_construction',
  projectId: '11111111-1111-4111-8111-111111111111',
  deliveryFields: {
    projectManagerStaffId: '22222222-2222-4222-8222-222222222222',
    constructionStaffId: '33333333-3333-4333-8333-333333333333',
    debugStaffId: '44444444-4444-4444-8444-444444444444',
  },
  constructionExecution: null,
  debuggingExecution: null,
};

test('external debugging blocks project-manager transfer while construction staff can transfer', () => {
  const projectManager = {
    staffId: '22222222-2222-4222-8222-222222222222',
    staffType: 'internal_engineer',
    admin: false,
    permissions: new Set(),
  };
  const constructionStaff = {
    staffId: '33333333-3333-4333-8333-333333333333',
    staffType: 'internal_engineer',
    admin: false,
    permissions: new Set(['delivery_construction:transfer']),
  };

  assert.equal(
    deliveryTicketActions(baseRow, projectManager, true).includes('debugging:transfer'),
    false,
  );
  assert.equal(
    deliveryTicketActions(baseRow, constructionStaff, true).includes('debugging:transfer'),
    true,
  );
});

test('internal debugging still allows the project manager to transfer', () => {
  const projectManager = {
    staffId: '22222222-2222-4222-8222-222222222222',
    staffType: 'internal_engineer',
    admin: false,
    permissions: new Set(),
  };
  assert.equal(
    deliveryTicketActions({
      ...baseRow,
      deliveryFields: { ...baseRow.deliveryFields, debugStaffId: '22222222-2222-4222-8222-222222222222' },
    }, projectManager, false).includes('debugging:transfer'),
    true,
  );
});

test('mobile task routing gives the external assignee the debugging task and keeps it away from the project manager', () => {
  assert.deepEqual(mobileTasks(baseRow, '22222222-2222-4222-8222-222222222222').map(task => task.id), []);
  assert.deepEqual(mobileTasks(baseRow, '44444444-4444-4444-8444-444444444444').map(task => task.id), ['debugging']);
});

test('mobile task routing gives the fallback debugging task to the project manager', () => {
  const row = {
    ...baseRow,
    deliveryFields: { ...baseRow.deliveryFields, debugStaffId: '22222222-2222-4222-8222-222222222222' },
  };
  assert.deepEqual(mobileTasks(row, '22222222-2222-4222-8222-222222222222').map(task => task.id), ['debugging']);
});
