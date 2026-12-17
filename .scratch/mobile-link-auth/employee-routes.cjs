require('reflect-metadata');
const fs = require('node:fs');
const path = require('node:path');
const { AppModule } = require('../../dist/server/app.module.js');
const methods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD'];
const visited = new Set(), result = new Set();
function walk(entry) {
  const mod = entry.module || entry;
  if (!mod || visited.has(mod)) return;
  visited.add(mod);
  for (const controller of Reflect.getMetadata('controllers', mod) || []) {
    const prefixes = [Reflect.getMetadata('path', controller)].flat();
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = controller.prototype[name];
      if (typeof handler !== 'function') continue;
      const method = Reflect.getMetadata('method', handler);
      const paths = Reflect.getMetadata('path', handler);
      if (method === undefined || paths === undefined) continue;
      for (const prefix of prefixes) {
        if (typeof prefix !== 'string' || !prefix.startsWith('openapi/employee')) continue;
        if (prefix.includes('construction-customer')) continue;
        for (const suffix of [paths].flat()) {
          const route = ('/' + [prefix, suffix].filter(Boolean).join('/')).replace(/\/+/g, '/').replace(/\/$/, '');
          result.add(methods[method] + ' ' + route);
        }
      }
    }
  }
  for (const child of [...Reflect.getMetadata('imports', mod) || [], ...entry.imports || []]) walk(child);
}
walk(AppModule);
const routes = [...result].sort();
if (!routes.includes('GET /openapi/employee/ui') || routes.some(x => x.includes('undefined'))) throw Error('Invalid route inventory');
fs.writeFileSync(path.join(__dirname, 'employee-routes.json'), JSON.stringify(routes, null, 2) + '\n');
console.log('Enumerated', routes.length, 'employee routes. No legacy OpenAPI grants.');
