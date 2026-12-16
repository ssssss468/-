const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function loadService() {
  const file = root + '/server/modules/delivery/legacy/modules/subsystem/license-service-company.service.ts';
  const serviceModule = new Module(file, module);
  serviceModule.paths = Module._nodeModulePaths(root);
  serviceModule._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return serviceModule.exports.LicenseServiceCompanyService;
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

function statusFromError(error) {
  return error.getStatus ? error.getStatus() : null;
}

async function rejection(action) {
  try {
    await action();
  } catch (error) {
    return error;
  }
  throw new Error('expected the action to reject');
}

test('parses the legacy company_list/name response and rejects duplicate names', async () => {
  const Service = loadService();
  const requests = [];
  const service = new Service(async (url, init) => {
    requests.push({ url, init });
    return jsonResponse({ company_list: [{ name: ' 广东艾科智泊科技股份有限公司 ' }, { name: '客户公司' }] });
  });
  const directory = await service.list();
  assert.deepEqual(directory.companies, ['广东艾科智泊科技股份有限公司', '客户公司']);
  assert.equal(directory.source, 'legacy-9527');
  assert.equal(new URL(requests[0].url).pathname, '/api/admin/license_apply/get_company_list');
  assert.equal(requests[0].init.method, 'POST');
  assert.equal(requests[0].init.body, '{}');
  await assert.rejects(() => new Service(async () => jsonResponse({
    company_list: [{ name: '重复公司' }, { name: '重复公司' }],
  })).list(), /重复名称/);
});

test('maps missing, empty, blank, HTTP, timeout and connection failures to actionable errors', async () => {
  const Service = loadService();
  await assert.rejects(() => new Service(async () => jsonResponse({})).list(), /缺少company_list/);
  await assert.rejects(() => new Service(async () => jsonResponse({ company_list: [] })).list(), /目录为空/);
  await assert.rejects(() => new Service(async () => jsonResponse({ company_list: [{ name: '  ' }] })).list(), /空名称/);
  const httpFailure = await rejection(() => new Service(async () => jsonResponse({ message: 'down' }, 500)).list());
  assert.equal(httpFailure.message.includes('HTTP 500'), true);
  const timeout = new Error('aborted');
  timeout.name = 'TimeoutError';
  const timeoutFailure = await rejection(() => new Service(async () => { throw timeout; }).list());
  assert.equal(statusFromError(timeoutFailure), 503);
  const networkFailure = await rejection(() => new Service(async () => { throw new Error('connect timeout'); }).list());
  assert.equal(statusFromError(networkFailure), 503);
});

test('reads the 9527 business envelope and rejects an expired login response', async () => {
  const Service = loadService();
  const directory = await new Service(async () => jsonResponse({
    code: 20000, data: { company_list: [{ name: '权威目录公司' }] },
  })).list();
  assert.deepEqual(directory.companies, ['权威目录公司']);
  await assert.rejects(() => new Service(async () => jsonResponse({
    code: 50014, data: { company_list: [{ name: '过期认证数据' }] },
  })).list(), /登录认证/);
});

test('Nest can instantiate the real service without a fetch-function provider', async () => {
  require('reflect-metadata');
  const { NestFactory } = require('@nestjs/core');
  const { Module: NestModule } = require('@nestjs/common');
  const Service = loadService();
  class DirectoryModule {}
  NestModule({ providers: [Service] })(DirectoryModule);
  const application = await NestFactory.createApplicationContext(DirectoryModule, { logger: false, abortOnError: false });
  assert(application.get(Service) instanceof Service);
  await application.close();
});

test('validation always reads the current directory and rejects stale selections', async () => {
  const Service = loadService();
  let reads = 0;
  const service = new Service(async () => {
    reads += 1;
    return jsonResponse({ company_list: [{ name: '当前有效公司' }] });
  });
  await service.validateSelected(' 当前有效公司 ');
  assert.equal(reads, 1);
  await assert.rejects(() => service.validateSelected('历史公司'), /不在当前9527目录/);
  assert.equal(reads, 2);
});

test('controller validates the selected company before submit writes and relaunch creates', () => {
  const source = fs.readFileSync(root + '/server/modules/delivery/legacy/modules/subsystem/license.controller.ts', 'utf8');
  const parsed = ts.createSourceFile('license.controller.ts', source, ts.ScriptTarget.ES2022, true);
  const methods = new Map(parsed.statements
    .filter(node => ts.isClassDeclaration(node))
    .flatMap(node => node.members)
    .filter(node => ts.isMethodDeclaration(node) && node.name?.getText())
    .map(node => [node.name.getText(), node]));
  const submit = methods.get('submit').body.getText();
  const relaunch = methods.get('relaunch').body.getText();
  const serviceCompanyMethod = methods.get('serviceCompanies');
  assert.equal(serviceCompanyMethod.modifiers.some(node => node.getText().includes("CanRole(['aiservice_admin'])")), true);
  assert.equal(serviceCompanyMethod.modifiers.some(node => node.getText().includes("Get('service-companies')")), true);
  assert.ok(submit.indexOf('validateSelected') > -1);
  assert.ok(submit.indexOf('validateSelected') < submit.indexOf('files.verify'));
  assert.ok(submit.indexOf('validateSelected') < submit.indexOf('nextLicenseCode'));
  assert.ok(relaunch.indexOf('validateSelected') > -1);
  assert.ok(relaunch.indexOf('validateSelected') < relaunch.indexOf('createInstance'));
  assert.doesNotMatch(source, /company_list.*fallback|LICENSE_COMPANY_FALLBACK/);
});

test('sends the legacy token only from server-side configuration', async () => {
  const Service = loadService();
  const requests = [];
  const previous = {
    base: process.env.AISERVICE_LICENSE_COMPANY_BASE_URL,
    token: process.env.AISERVICE_LICENSE_COMPANY_TOKEN,
  };
  process.env.AISERVICE_LICENSE_COMPANY_BASE_URL = 'https://gateway.example/internal/api';
  delete process.env.AISERVICE_LICENSE_COMPANY_TOKEN;
  const service = new Service(async (url, init) => {
    requests.push({ url, headers: init.headers });
    return jsonResponse({ company_list: [{ name: '真实目录公司' }] });
  });
  await service.list();
  assert.equal(requests[0].url, 'https://gateway.example/internal/api/admin/license_apply/get_company_list');
  assert.equal('X-Token' in requests[0].headers, false);
  process.env.AISERVICE_LICENSE_COMPANY_TOKEN = 'server-only-legacy-token';
  const authenticated = new Service(async (_url, init) => {
    assert.equal(init.headers['X-Token'], 'server-only-legacy-token');
    return jsonResponse({ company_list: [{ name: '真实目录公司' }] });
  });
  await authenticated.list();
  if (previous.base === undefined) delete process.env.AISERVICE_LICENSE_COMPANY_BASE_URL;
  else process.env.AISERVICE_LICENSE_COMPANY_BASE_URL = previous.base;
  if (previous.token === undefined) delete process.env.AISERVICE_LICENSE_COMPANY_TOKEN;
  else process.env.AISERVICE_LICENSE_COMPANY_TOKEN = previous.token;
});
