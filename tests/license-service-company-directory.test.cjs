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

test('手填真实服务单位在目录不可用时仍可提交预检，名称校验在业务写入前执行', async () => {
  require('../scripts/register-server-ts.cjs');
  const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
  const { LicenseInputSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts');
  const inputSource = new LicenseInputSourceService({});
  inputSource.companyOptions = async () => { throw Error('目录不可用时不应成为名称门禁'); };
  assert.equal(await inputSource.resolveServiceCompany(' 艾科智泊 '), '广东艾科智泊科技股份有限公司');
  let writes = 0;
  const preflightNames = [];
  const controller = new LicenseController({
    transaction: async () => { writes++; throw Error('reached write boundary'); },
  }, {
    preflight: async (_type, payload) => {
      preflightNames.push(payload.service_company);
      return { missing: [], errors: [], fields: [] };
    },
  }, undefined, { verify: async files => files }, inputSource,
  { searchCurrent: async () => ({ phone: '13800000000', departmentName: '产品部', departments: ['od-fixture'] }) });
  controller.checkedSources = async payload => ({ payload, legacyId: 'fixture-subsystem' });
  const valid = {
    apply_type: 0, software_type: 0, seller_user: '测试销售', pro_name: '测试子系统',
    related_project_id: 'fixture-project', software_system: '停车收费系统',
    subsystem_id: 'fixture-subsystem', service_company: '  客户真实单位  ',
    contract_code: 'FIXTURE-CONTRACT', resign_type: 0, mac_addr: '00:11:22:33:44:55',
    expire_time: -1, equipment_brand: 1,
  };
  const request = { userContext: { userId: 'fixture-user', userName: '隔离申请人' } };
  await assert.rejects(controller.submit(valid, request), /reached write boundary/);
  assert.equal(writes, 1);
  assert.deepEqual(preflightNames, ['客户真实单位']);
  for (const value of ['x'.repeat(201), '客户\u0000单位']) {
    await assert.rejects(controller.submit({ ...valid, service_company: value }, request),
      error => error.getStatus() === 400);
  }
  assert.equal(writes, 1);
  for (const value of ['', ' ']) {
    await assert.rejects(controller.submit({ ...valid, service_company: value }, request), /服务单位/);
    assert.equal(writes, 1);
  }
});

test('重新发起沿用原申请真实单位并保留所有者门禁，无需旧目录在线', async () => {
  require('../scripts/register-server-ts.cjs');
  const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
  const saved = {
    id: 'fixture-application', applyUser: 'fixture-user', applyStatus: 6, applyTypeCode: 0,
    softwareTypeCode: 0, licenseCode: 'L-FIXTURE', proName: '正式子系统',
    applyPayload: { service_company: '客户真实单位', subsystem_id: 'fixture-subsystem' },
  };
  let launched;
  let updates = 0;
  const controller = new LicenseController({
    select: () => ({ from: () => ({ where: async () => [saved] }) }),
    update: () => ({ set: () => ({ where: () => ({ returning: async () => {
      updates++;
      return [{ id: saved.id }];
    } }) }) }),
  }, {
    preflight: async () => ({ missing: [], errors: [], fields: [] }),
    createInstance: async (_id, _type, payload) => { launched = payload; },
  }, undefined, { verify: async files => files }, {
    companyOptions: async () => { throw Error('旧目录不可用'); },
  }, { searchCurrent: async () => ({ phone: '13800000000', departmentName: '产品部', departments: ['od-fixture'] }) });
  controller.checkedSources = async payload => ({ payload, legacyId: 'fixture-subsystem' });
  await controller.relaunch({ id: saved.id }, { userContext: { userId: 'fixture-user', userName: '隔离申请人' } });
  assert.equal(launched.payload.service_company, '客户真实单位');
  assert.equal(updates, 1);
  await assert.rejects(controller.relaunch({ id: saved.id }, {
    userContext: { userId: 'other-user', userName: '其他人员' },
  }), /原申请人/);
  assert.equal(updates, 1);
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
