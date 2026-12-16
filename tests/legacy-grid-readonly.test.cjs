require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ArchiveService } = require('../server/modules/delivery/legacy/modules/archive/archive.service.ts');
test('CRM网格旧写接口拒绝新增、编辑和启停且不访问数据库', async () => {
  let calls = 0;
  const database = new Proxy({}, { get() { calls++; throw Error('不应访问数据库'); } });
  const service = new ArchiveService(database);
  for (const [method, args] of [
    ['createGrid', [{ province: '广东', city: '佛山', district: '禅城' }]],
    ['updateGrid', ['existing', { name: '覆盖CRM' }]],
    ['updateGridStatus', ['existing', { status: 'inactive' }]],
  ]) {
    await assert.rejects(service[method](...args), error => error.getStatus() === 403 && error.message.includes('CRM'));
  }
  assert.equal(calls, 0);
});
