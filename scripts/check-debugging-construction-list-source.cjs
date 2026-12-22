const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const source = root + '/server/modules/delivery/legacy/modules/ticket/debugging-inspection-context.ts';
const mod = new Module(source, module);
mod.paths = Module._nodeModulePaths(root);
const originalRequire = mod.require.bind(mod);
mod.require = id => {
  if (id === '@shared/delivery-source/debugging-execution') {
    return { };
  }
  return originalRequire(id);
};
mod._compile(ts.transpileModule(fs.readFileSync(source, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, source);

const { debuggingInspectionContext } = mod.exports;
const url = 'https://files.example.test/ticket-construction-checklist.xlsx';

const applicable = debuggingInspectionContext({
  needConstruction: true,
  constructionStaffType: 'provider_engineer',
  constructionChecklistUrl: url,
});
assert.equal(applicable.checklistStatus, 'available');
assert.deepEqual(applicable.files, [{
  name: '点击查看文档',
  url,
  filePath: 'ticket-construction-checklist',
}]);

const noConstruction = debuggingInspectionContext({
  needConstruction: false,
  constructionChecklistUrl: url,
});
assert.equal(noConstruction.checklistStatus, 'not_applicable');
assert.deepEqual(noConstruction.files, []);

const missing = debuggingInspectionContext({
  needConstruction: true,
  constructionChecklistUrl: '',
});
assert.equal(missing.checklistStatus, 'missing');
assert.deepEqual(missing.files, []);

console.log('PASS debugging task uses ticket construction checklist link, hides it for no-construction tickets, and reports missing ticket configuration');
