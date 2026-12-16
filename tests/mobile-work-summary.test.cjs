require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { MobileWorkController } = require('../dist/server/modules/delivery/legacy/modules/ticket/mobile-work.controller.js');

test('本人任务列表给手机卡片提供实际施工时间和联系人，旧单保留联系人且不查询整单来源', async () => {
  const staffId = '22222222-2222-4222-8222-222222222222';
  const row = {
    id: '11111111-1111-4111-8111-111111111111', ticketType: 'delivery', ticketNo: 'SC-SUMMARY',
    projectId: 'project', currentNode: 'construction', status: 'pending_construction',
    needConstruction: true, dispatchMode: 'none', handlerStaffId: staffId,
    serviceAddress: '测试服务地址', contactName: '历史联系人', createdAt: new Date('2026-12-16T00:00:00Z'),
    deliveryFields: { constructionStaffId: staffId, parkingContact: '本单联系人', plannedConstructionStart: '2026-12-17T02:30:00Z' },
  };
  let actor = staffId;
  const controller = new MobileWorkController(
    { select: () => ({ from: () => ({ where: () => ({ orderBy: async () => [row] }) }) }) },
    { actor: async () => actor },
    { mapTicketItems: async () => [{ projectName: '测试项目' }] },
    { get: async () => { throw Error('List should not fetch full project/Base document'); } },
    { candidateIds: async () => [], plannedTask: async () => null },
    {},
  );
  const request = { userContext: { userId: 'test-user' } };
  const [current] = await controller.list(request);
  assert.deepEqual(current.info, { parkingContact: '本单联系人', plannedConstructionStart: '2026-12-17T02:30:00Z' });
  assert(current.tasks.some(task => task.id === 'construction'));
  row.deliveryFields = { constructionStaffId: staffId };
  const [historical] = await controller.list(request);
  assert.deepEqual(historical.info, { parkingContact: '历史联系人', plannedConstructionStart: null });
  actor = 'unassigned-person';
  assert.deepEqual(await controller.list(request), []);
});
