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
const { ReviewScenesService } = require('../dist/server/modules/delivery/legacy/modules/ticket/review-scenes.service');

test('评审子系统准备不新建SQL主档，也不通过普通保存绕过正式关联', async () => {
  const service = Object.create(ReviewScenesService.prototype);
  let writes = 0;
  Object.assign(service, {
    records: async () => [{ sceneId: 'scene', ticketId: 'ticket' }],
    prepare: async () => {},
    support: { getTicketOrThrow: async () => ({ currentNode: 'debugging' }) },
    fields: { get: async () => ({ values: { subsystemIds: [] } }),
      createSubsystem: async () => { writes++; throw Error('must not create SQL master'); },
      save: async () => { writes++; throw Error('must not bypass association'); } },
  });
  await assert.rejects(service.pcFixture('scene', 'subsystem', 'operator'), /选择本项目正式Base档案/);
  assert.equal(writes, 0);
  service.fields.get = async () => ({ values: { subsystemIds: ['base:recOfficial'] } });
  service.detail = async () => ({ success: true });
  assert.deepEqual(await service.pcFixture('scene', 'subsystem', 'operator'), { success: true });
  assert.equal(writes, 0);
});
