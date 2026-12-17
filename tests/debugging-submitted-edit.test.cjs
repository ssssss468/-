require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DebuggingExecutionService } = require('../server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts');
const { debuggingState } = require('../shared/delivery-source/debugging-execution.ts');
const ticketId = '11111111-1111-4111-8111-111111111111';
const file = { name: 'checklist.pdf', url: 'https://example.com/checklist', filePath: 'debugging/' + ticketId + '/checklist.pdf' };
const photoFile = key => ({ name: key + '.jpg', url: 'https://example.com/' + key + '.jpg', filePath: 'debugging/' + ticketId + '/' + key + '.jpg' });
const completeDraft = {
  values: {
    equipmentConsistent: '一致',
    'subsystem:base:recMain': '调试通过',
    trainingStart: '2026-12-17T08:00',
    trainingEnd: '2026-12-17T09:00',
  },
  files: {
    debugInspection: [file],
    'sub:base:recMain:overview': [photoFile('panorama')],
    'sub:base:recMain:deviceFront': [photoFile('front-1'), photoFile('front-2')],
    'sub:base:recMain:deviceSide': [photoFile('side-1'), photoFile('side-2'), photoFile('side-3'), photoFile('side-4')],
    'sub:base:recMain:night': [photoFile('night')],
    'sub:base:recMain:runningVideo': [photoFile('running')],
    training: [file],
  },
};
function fixture(status = 'pending_customer_acceptance') {
  const state = debuggingState.parse({
    appointmentAt: '2026-12-17T00:00:00Z',
    visits: [{
      id: 'visit-1', at: '2026-12-17T01:00:00Z', longitude: 113, latitude: 23, address: '隔离地址',
      staffId: 'staff-1', userId: 'user-1', outAt: null, outFile: null, signFile: file,
    }],
    receiptAt: '2026-12-17T02:00:00Z',
    customerAt: '2026-12-17T03:00:00Z',
    submittedVisitCount: 1,
    done: ['inspection', 'devices', 'training'],
    draft: structuredClone(completeDraft),
  });
  const row = {
    id: ticketId, ticketNo: 'SC-EDIT', ticketType: 'delivery', currentNode: 'debugging',
    status, dispatchMode: 'onsite', needConstruction: false, projectId: 'project-1',
    updatedAt: new Date('2026-12-17T00:00:00Z'), deliveryRevision: 4,
    deliveryFields: { debugStaffId: 'staff-1', subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' },
    constructionExecution: {},
  };
  let operations = 0;
  const db = {
    select: projection => ({ from: table => ({ where: () => ({ orderBy: () => ({ limit: () => ({ then: resolve => resolve([]) }) }) }) }) }),
    update: table => ({ set: patch => ({ where: () => ({ returning: async () => {
      Object.assign(row, patch); operations++;
      return [{ id: row.id }];
    } }) }) }),
    insert: table => ({ values: async value => { operations++; (row.__records ??= []).push(value); if(value?.executionPayload?.debugging) row.__lastState=value.executionPayload.debugging; } }),
    transaction: async action => action(db),
  };
  const service = new DebuggingExecutionService(db, { getTicketOrThrow: async () => row, nextExecRecordNo: async () => 'REC-' + (++row.recordNo ?? 1) }, {
    get: async () => ({
      debugMode: 'onsite', projectId: 'project-1',
      values: { debugStaffId: 'staff-1', subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' },
      source: { acceptanceRequirement: 'online' },
      subsystems: [{ id: 'base:recMain', number: 'SYS-001', name: '隔离系统', productType: '出入口系统', systemSoftware: 'ACS', parkcode: 'P-1', sourceParkcode: '' }],
    }),
  });
  service.get = async () => ({ revision: row.deliveryRevision, canEdit: true, status: row.status, currentNode: 'debugging', state, fields: { debugMode: 'onsite', projectId: 'project-1', values: { subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' }, subsystems: [{ id: 'base:recMain', number: 'SYS-001', name: '隔离系统', productType: '出入口系统', systemSoftware: 'ACS', parkcode: 'P-1', sourceParkcode: '' }], source: { acceptanceRequirement: 'online' } }, inspectionContext: { constructionInternal: false, checklistStatus: 'not_applicable', files: [] } });
  service.actor = async () => ({ id: 'staff-1', staffType: 'internal_engineer', name: '隔离执行人' });
  service.file = () => {};
  return { row, service, writes: () => operations, document: async () => await service.get(ticketId, 'user'), lastState: () => row.__lastState };
}
test('submitted debugging tasks can be edited and resubmitted before terminal states', async () => {
  const env = fixture();
  const updated = await env.service.command(ticketId, { action: 'task', revision: 4, task: 'inspection', draft: { ...completeDraft, values: { ...completeDraft.values, equipmentConsistent: '不一致', inconsistentNote: '补充差异说明' } } }, 'user');
  assert.equal(env.lastState()?.draft?.values?.equipmentConsistent, '不一致');
  
  assert.equal(updated.state.done.includes('inspection'), true);
  assert.equal(updated.state.submittedVisitCount, 1);
  const before = env.writes();
  const submitted = await env.service.command(ticketId, { action: 'receipt', revision: env.row.deliveryRevision }, 'user');
  assert.ok(env.writes() > before);
  assert.equal(env.lastState()?.receiptAt !== '2026-12-17T02:00:00Z', true);
});
test('terminal debugging records stay readonly', async () => {
  const env = fixture('completed');
  await assert.rejects(env.service.command(ticketId, { action: 'receipt', revision: 4 }, 'user'), /工单已结束|当前节点不可办理调试/);
});
