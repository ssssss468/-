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
  const env = fixture();
  env.row.status = 'pending_construction';
  await assert.rejects(env.service.createSubsystem('ticket', subsystemBody, 'owner', []),
    error => error.getStatus() === 403 && /当前阶段不允许/.test(error.message));
  assert.equal(env.writes.length, 0);
  console.log('REPRO P1: pending_construction new subsystem is rejected before Base, despite early preparation allowed');
})();
