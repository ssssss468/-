require('reflect-metadata');
const { Module, Global } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const core = require('@lark-apaas/fullstack-nestjs-core');
const { AppModule } = require('../../dist/server/app.module.js');
const { EmployeeIdentityGuard } = require('../../dist/server/modules/employee-auth/employee-identity.guard.js');
const { EmployeeFileResponseInterceptor } = require('../../dist/server/modules/employee-auth/employee-files.js');
const empty = new Proxy({}, { get: (_, key) => key === 'then' ? undefined : () => empty });
const database = { select: () => empty, execute: async () => [], insert: () => empty, update: () => empty };
const noCalls = new Proxy({}, { get: (_, key) => key === 'then' ? undefined : () => Promise.resolve([]) });
const entries = Object.entries(core).filter(([name, value]) => typeof value === 'function' && /^[A-Z]/.test(name));
const providers = entries.map(([, token]) => ({ provide: token, useValue: noCalls }));
providers.push({ provide: core.DRIZZLE_DATABASE, useValue: database });
providers.push({ provide: core.RequestContextService, useValue: new core.RequestContextService() });
providers.push({ provide: core.PlatformHttpClientService, useValue: { instance: noCalls } });
class IsolatedPlatform {}
Global()(IsolatedPlatform);
Module({ providers, exports: providers.map(entry => entry.provide) })(IsolatedPlatform);
const imports = Reflect.getMetadata('imports', AppModule).filter(entry => (entry.module ?? entry).name !== 'PlatformModule');
class IsolatedApp {}
Module({ imports: [IsolatedPlatform, ...imports], providers: Reflect.getMetadata('providers', AppModule) })(IsolatedApp);
(async () => {
  const app = await NestFactory.createApplicationContext(IsolatedApp, { logger: false, abortOnError: false });
  try {
    if (!(app.get(EmployeeIdentityGuard) instanceof EmployeeIdentityGuard)) throw Error('Employee guard not exported');
    if (!(app.get(EmployeeFileResponseInterceptor) instanceof EmployeeFileResponseInterceptor)) throw Error('File interceptor not exported');
    console.log('PASS real application business-module graph, employee guard and file interceptor resolve in Nest');
  } finally { await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
