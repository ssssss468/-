const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const cache = new Map();
function load(filename) {
  if (cache.has(filename)) return cache.get(filename).exports;
  const mod = new Module(filename, module);
  cache.set(filename, mod);
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = name => name.startsWith('.')
    ? load(path.resolve(path.dirname(filename), name + '.ts'))
    : original(name);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return mod.exports;
}
module.exports = load(path.join(root, 'shared/delivery-source/task-submit-validation.ts'));
module.exports.subsystemPhotoRules = load(path.join(root, 'shared/delivery-source/subsystem-association.ts')).subsystemPhotoRules;
