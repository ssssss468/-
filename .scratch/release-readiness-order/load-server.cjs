const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { execFileSync } = require('node:child_process');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const cache = new Map();
function load(relative, overrideSource) {
  const file = path.resolve(root, relative);
  if (!overrideSource && cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  if (!overrideSource) cache.set(file, mod);
  mod.paths = Module._nodeModulePaths(root);
  const native = mod.require.bind(mod);
  mod.require = id => {
    if (id === '@nestjs/common') return native(id);
    if (id === '@lark-apaas/fullstack-nestjs-core') return { DRIZZLE_DATABASE: 'isolated-db' };
    if (id.startsWith('@shared/')) return load('shared/' + id.slice(8) + '.ts');
    if (id.endsWith('/schema')) return load(path.resolve(path.dirname(file), id) + '.ts');
    if (id.startsWith('.')) {
      const next = path.resolve(path.dirname(file), id) + '.ts';
      if (next.includes(path.sep + 'shared' + path.sep)) return load(next);
      if (id === './grid-manager') return { gridManagerId: native('drizzle-orm').sql`NULL` };
      if (id === './amap-geocode') return { validateServiceAddress: async () => {} };
      return {};
    }
    return native(id);
  };
  const text = overrideSource ?? (process.argv.includes('--baseline')
    ? execFileSync('git', ['show', '4730e05:' + path.relative(root, file).replaceAll('\\', '/')], { cwd: root, encoding: 'utf8' })
    : fs.readFileSync(file, 'utf8'));
  mod._compile(ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return mod.exports;
}
module.exports = { load, root };
