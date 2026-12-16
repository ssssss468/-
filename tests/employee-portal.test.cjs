require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { Module: NestModule } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file, m);
  m.paths = module.paths;
  m.require = name => name.startsWith('.') ?
    load(path.relative(root, path.resolve(path.dirname(file), name + '.ts'))) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    experimentalDecorators: true, emitDecoratorMetadata: true,
  } }).outputText, file);
  return m.exports;
}

test('按实际方法和模板选择受限key，拒绝无范围和其他OpenAPI', () => {
  const { upstreamKey } = load('employee-portal/server/upstream-auth.ts');
  const before = process.env.EMPLOYEE_PORTAL_KEYRING;
  try {
    process.env.EMPLOYEE_PORTAL_KEYRING = JSON.stringify({ keys: [
      { key: 'auth-key', routes: ['POST /openapi/employee/auth/login'] },
      { key: 'task-key', routes: ['GET /openapi/employee/delivery-migrated/mobile-work/:id'] },
    ] });
    assert.equal(upstreamKey('POST', '/openapi/employee/auth/login'), 'auth-key');
    assert.equal(upstreamKey('GET', '/openapi/employee/delivery-migrated/mobile-work/ticket-id'), 'task-key');
    assert.throws(() => upstreamKey('POST', '/openapi/employee/delivery-migrated/mobile-work/ticket-id'));
    assert.throws(() => upstreamKey('POST', '/openapi/customer-pilot'));
    process.env.EMPLOYEE_PORTAL_KEYRING = JSON.stringify({ keys: [{ key: 'invalid', routes: ['GET /openapi/*'] }] });
    assert.throws(() => upstreamKey('GET', '/openapi/employee/ui'));
  } finally {
    if (before === undefined) delete process.env.EMPLOYEE_PORTAL_KEYRING;
    else process.env.EMPLOYEE_PORTAL_KEYRING = before;
  }
});

test('手机入口真实HTTP验证会话、Origin、路径、链接和构建更新', async t => {
  const { PortalApiController, PortalViewController, PortalAssetsController } = load('employee-portal/server/portal.controller.ts');
  const { currentUi, uiAsset } = load('employee-portal/server/ui-cache.ts');
  const originalFetch = global.fetch;
  const before = { ...process.env };
  const portalPath = '/app/app_17m3k7g91jy';
  process.env.EMPLOYEE_PORTAL_API_KEY = 'isolated-server-only-key';
  process.env.EMPLOYEE_PORTAL_BASE_PATH = portalPath;
  process.env.EMPLOYEE_PORTAL_ORIGIN = 'https://portal.invalid';
  let version = 'a'.repeat(20), calls = [];
  global.fetch = async (url, options = {}) => {
    if (!String(url).startsWith('https://m9odojouw5.feishuapp.com/')) return originalFetch(url, options);
    calls.push({ url: String(url), options });
    assert.equal(options.headers.Authorization, 'Bearer isolated-server-only-key');
    const route = new URL(url).pathname;
    if (route.endsWith('/ui')) return Response.json({ code: 0, data: {
      version, html: '<title>Original</title><script src="/assets/index.js"></script>', files: ['index.js', 'style.css'],
    } });
    if (route.includes('/ui/assets/')) return new Response(route.endsWith('.css') ? 'url(/assets/test.svg)' : 'window.test=1');
    if (route.endsWith('/auth/login')) return Response.json({ code: 0, data: {
      session: 'signed-isolated-session', profile: { authenticated: true, mode: 'sms', staffName: '测试员工' },
    } });
    if (route.endsWith('/auth/session')) return Response.json({ data: { enabled: true, authenticated: false } });
    return Response.json({ data: { ok: true, query: new URL(url).search } });
  };
  class Root {}
  NestModule({ controllers: [PortalApiController, PortalAssetsController, PortalViewController] })(Root);
  const app = await NestFactory.create(Root, { logger: false });
  app.use((req, res, next) => {
    req.userContext = {};
    req.cookies = Object.fromEntries((req.headers.cookie || '').split(';').filter(Boolean).map(pair => {
      const n = pair.indexOf('='); return [pair.slice(0, n).trim(), pair.slice(n + 1)];
    }));
    next();
  });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  async function request(route, body, cookie, origin = 'https://portal.invalid', agent) {
    return originalFetch(base + route, { method: body === undefined ? 'GET' : 'POST', redirect: 'manual',
      headers: { origin, ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}), ...(agent ? { 'user-agent': agent } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  }
  try {
    await t.test('无会话业务请求拒绝且不调用主应用', async () => {
      const count = calls.length;
      assert.equal((await request('/api/delivery-migrated/mobile-work')).status, 401);
      assert.equal(calls.length, count);
      assert.equal((await request('/api/unknown')).status, 404);
      assert.equal((await request('/api/employee-auth/send', {}, null, 'https://other.invalid')).status, 403);
    });
    await t.test('登录token仅写入安全cookie，原工单参数原样转发', async () => {
      const response = await request('/api/employee-auth/login', { phone: '13800138000', code: '123456' });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.authenticated, true);
      assert.equal(body.session, undefined);
      const cookie = response.headers.get('set-cookie');
      assert.match(cookie, /HttpOnly/); assert.match(cookie, /Secure/);
      assert.match(cookie, new RegExp('Path=' + portalPath));
      const data = await request('/api/delivery-migrated/mobile-work/id?category=debugging&task=debugging', undefined, cookie.split(';')[0]);
      assert.equal(data.status, 200);
      assert.equal((await data.json()).query, '?category=debugging&task=debugging');
      assert.equal(calls.at(-1).options.headers['x-aiservice-employee-session'], 'signed-isolated-session');
    });
    await t.test('飞书链接保留原任务且首页直接进入手机首页', async () => {
      const response = await request('/delivery/m/work/id?category=debugging&task=debugging', undefined, null, undefined, 'Lark/7.0');
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/id?category=debugging&task=debugging');
      assert.equal((await request('/')).headers.get('location'), portalPath + '/delivery/m/start');
    });
    await t.test('刷新检查主应用构建更新并限制资源范围', async () => {
      const one = await currentUi(portalPath);
      assert.match(one.html, /employee-ui\/aaaaaaaaaaaaaaaaaaaa\/index.js/);
      assert(!one.html.includes('isolated-server-only-key'));
      const firstAsset = await uiAsset(version, 'style.css', portalPath);
      assert.match(firstAsset.bytes.toString(), /employee-ui\/aaaaaaaaaaaaaaaaaaaa/);
      version = 'b'.repeat(20);
      const two = await currentUi(portalPath);
      assert.equal(two.version, version);
      assert.notEqual(two.version, one.version);
      assert(await uiAsset(one.version, 'index.js', portalPath));
      assert.equal(await uiAsset(version, '../.env', portalPath), null);
      assert.equal(await uiAsset(version, 'index.js.map', portalPath), null);
    });
    await t.test('退出清cookie，客户和PC链接不被员工入口替换', async () => {
      const response = await request('/api/employee-auth/logout', {});
      assert.match(response.headers.get('set-cookie'), /aiservice_employee=;/);
      process.env.AISERVICE_EMPLOYEE_ENTRY_URL = 'https://portal.feishuapp.com' + portalPath;
      const { employeeEntryLink } = load('server/modules/employee-auth/employee-entry-links.ts');
      const main = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
      assert.equal(employeeEntryLink(main + '/delivery/m/start'), 'https://portal.feishuapp.com' + portalPath + '/delivery/m/start');
      assert.equal(employeeEntryLink(main + '/delivery/customer/token'), main + '/delivery/customer/token');
      assert.equal(employeeEntryLink(main + '/delivery/tickets'), main + '/delivery/tickets');
    });
  } finally {
    await app.close(); global.fetch = originalFetch;
    for (const key of ['EMPLOYEE_PORTAL_API_KEY', 'EMPLOYEE_PORTAL_BASE_PATH', 'EMPLOYEE_PORTAL_ORIGIN', 'AISERVICE_EMPLOYEE_ENTRY_URL']) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
  }
});
