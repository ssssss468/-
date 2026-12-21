const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const root = path.resolve(__dirname, '..'), ts = require('typescript');
require('reflect-metadata');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = path.join(root, 'shared', name.slice(8));
  if (name.startsWith('@shared/') && !fs.existsSync(name + '.ts')) name += '.ts';
  if (name.startsWith('@server/')) name = path.join(root, 'server', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
require.extensions['.ts'] = function (mod, file) {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true,
  } }).outputText, file);
};
