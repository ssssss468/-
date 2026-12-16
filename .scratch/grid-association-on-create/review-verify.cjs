const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const file = path.join(root, 'tests/grid-association-create.test.cjs');
const source = fs.readFileSync(file, 'utf8').split("test('正式项目创建写正式表并回读")[0] +
  '\nmodule.exports = { fixture, subsystemBody };';
const isolated = new Module(file, module);
isolated.paths = module.paths;
isolated._compile(source, file);
(async () => {
  const { fixture, subsystemBody } = isolated.exports;
  for (const status of ['pending_construction', 'pending_debug_approval']) {
    const env = fixture(true);
    Object.assign(env.row, { status, currentNode: status === 'pending_construction' ? 'construction' : 'debugging' });
    const before = structuredClone(env.row);
    assert.ok((await env.service.options('ticket', 'owner', [], 'subsystem')).solutionOptions.length);
    assert.equal((await env.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
    assert.equal(env.writes.length, 1);
    assert.deepEqual(env.row, before);
  }
  console.log('PASS P1 fixed: pending_construction / pending_debug_approval options and create, ticket unchanged');
  const forbidden = fixture(true);
  const originalRead = forbidden.service.base.get;
  forbidden.service.base.get = async (kind, id) => {
    if (id.startsWith('recCreated')) throw new (require('@nestjs/common').ForbiddenException)('正式档案已写入但回读无权限');
    return originalRead(kind, id);
  };
  await assert.rejects(forbidden.service.createSubsystem('ticket', subsystemBody, 'owner', []),
    error => error.getStatus() === 502 && error.getResponse().creationMayExist === true);
  assert.equal(forbidden.writes.length, 1);
  assert.ok(JSON.parse(forbidden.db.data.dly_sys_param[0].paramValue).recordId);
  await assert.rejects(forbidden.service.createSubsystem('ticket', subsystemBody, 'owner', []),
    error => error.getStatus() === 502 && error.getResponse().creationMayExist === true);
  assert.equal(forbidden.writes.length, 1);
  forbidden.service.base.get = originalRead;
  assert.equal((await forbidden.service.createSubsystem('ticket', subsystemBody, 'owner', [])).id, 'base:recCreated1');
  assert.equal(forbidden.writes.length, 1);
  console.log('PASS P2 fixed: write/readback HTTP403 normalized to recoverable502, retry keeps same archive');
})();
