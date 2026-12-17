require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const http = require('node:http');
const ts = require('typescript');
const { PgDialect } = require('drizzle-orm/pg-core');
const root = path.resolve(__dirname, '..');
const modules = new Map();
let nextCode = 123;
function load(relative) {
  const file = path.resolve(root, relative);
  if (modules.has(file)) return modules.get(file).exports;
  const m = new Module(file, module); modules.set(file, m); m.paths = module.paths;
  m.require = name => name === 'node:crypto' ? { ...require(name), randomInt: () => nextCode } :
    name.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(file), name + '.ts'))) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true,
  } }).outputText, file);
  return m.exports;
}
const { CustomerSms } = load('server/modules/work-orders/customer-sms.ts');
const { employeeSmsGateway, sendEmployeeSms, employeeSmsGatewayStatus } = load('server/modules/work-orders/employee-sms-gateway.ts');

test('zby-04真实回环网关协议与员工验证码生命周期', async t => {
  const names = ['AILIANKE_TRANSFER_BASE_URL', 'SMS_TEMPLATE_ID', 'AISERVICE_CUSTOMER_SESSION_SECRET',
    'AISERVICE_SMS_ACCESS_KEY_ID', 'AISERVICE_SMS_ACCESS_KEY_SECRET', 'AISERVICE_SMS_SIGN', 'AISERVICE_SMS_TEMPLATE'];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const received = [];
  let status = 200, reply = { success: true, msg: 'OK' }, invalidJson = false;
  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET') { res.writeHead(405); res.end(); return; }
    let body = ''; for await (const chunk of req) body += chunk;
    received.push({ method: req.method, path: req.url, data: JSON.parse(body) });
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(invalidJson ? 'invalid-json' : JSON.stringify(reply));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  process.env.AILIANKE_TRANSFER_BASE_URL = 'http://127.0.0.1:' + server.address().port;
  process.env.SMS_TEMPLATE_ID = 'SMS_109370005';
  process.env.AISERVICE_CUSTOMER_SESSION_SECRET = 'isolated-sms-test-secret-with-at-least-32-characters';
  for (const name of names.filter(name => name.startsWith('AISERVICE_SMS_'))) delete process.env[name];
  const dialect = new PgDialect();
  let reserved = true, active = false, savedDigest, attempts = 0, expired = false;
  const queries = [];
  const db = { async execute(statement) {
    const query = dialect.sqlToQuery(statement); queries.push(query);
    if (query.sql.includes('INSERT INTO')) {
      if (!reserved) return [];
      savedDigest = query.params[1]; active = false; attempts = 0; expired = false;
      return [{ phone_key: query.params[0] }];
    }
    if (query.sql.includes('SET active = true')) { active = true; return []; }
    if (query.sql.includes('attempts = attempts + 1')) {
      if (!active || expired || attempts >= 5) return [];
      attempts++;
      const accepted = savedDigest === query.params[0];
      if (accepted) active = false;
      return [{ accepted }];
    }
    throw Error('Unexpected database operation');
  } };
  const sms = new CustomerSms(db);
  try {
    await t.test('只读诊断使用GET，不触发发码请求或数据库写入', async () => {
      const result = await employeeSmsGatewayStatus();
      assert.deepEqual(result, { configured: true, transportReachable: true, httpStatus: 405, templateId: 'SMS_109370005' });
      assert.equal(received.length, 0);
      assert.equal(queries.length, 0);
    });
    await t.test('四位前导零原样发送，模板变量和网关返回严格匹配', async () => {
      assert.equal(await sms.send('13800138000', 'employee'), true);
      assert.deepEqual(received.at(-1), { method: 'POST', path: '/sms/sendText',
        data: { phone: '13800138000', templateId: 'SMS_109370005', params: { name: '0123' } } });
      assert.equal(active, true);
      assert(!JSON.stringify(queries).includes('0123'), '数据库仅保存验证码HMAC');
      assert.equal(await sms.verify('13800138000', '9999', 'employee'), false);
      assert.equal(await sms.verify('13800138000', '0123', 'employee'), true);
      assert.equal(await sms.verify('13800138000', '0123', 'employee'), false);
      assert(queries.at(-1).sql.includes("interval '10 minutes'"));
    });
    await t.test('网关失败不激活验证码，不回退到其他发送商', async () => {
      for (const failure of [{ success: false }, { success: 'true' }, { msg: 'OK' }]) {
        reply = failure; await assert.rejects(sms.send('13800138000', 'employee'), /短信发送暂不可用/);
        assert.equal(active, false);
      }
      reply = { success: true }; status = 503;
      await assert.rejects(sms.send('13800138000', 'employee'));
      status = 200; invalidJson = true;
      await assert.rejects(sms.send('13800138000', 'employee'));
      invalidJson = false; reply = { success: true, msg: 'OK' };
    });
    await t.test('限流不发送，过期、错误次数耗尽及跨用途均拒绝', async () => {
      reserved = false; const count = received.length;
      assert.equal(await sms.send('13800138000', 'employee'), false); assert.equal(received.length, count);
      reserved = true; await sms.send('13800138000', 'employee'); expired = true;
      assert.equal(await sms.verify('13800138000', '0123', 'employee'), false);
      await sms.send('13800138000', 'employee');
      for (let i = 0; i < 5; i++) assert.equal(await sms.verify('13800138000', '9999', 'employee'), false);
      assert.equal(await sms.verify('13800138000', '0123', 'employee'), false);
      await sms.send('13800138000', 'employee');
      assert.equal(await sms.verify('13800138000', '000123', 'employee'), false);
      assert.equal(await sms.verify('13800138000', '0123', 'customer'), false);
      assert.equal(await sms.verify('13800138000', '000123', 'customer'), false);
      assert(queries.at(-1).sql.includes("interval '5 minutes'"), '客户仍保留原六位码五分钟有效期');
    });
    await t.test('缺配置、非法地址、HTTP异常不报告受理', async () => {
      const valid = process.env.AILIANKE_TRANSFER_BASE_URL;
      delete process.env.AILIANKE_TRANSFER_BASE_URL;
      await assert.rejects(sms.send('13800138000', 'employee'), /尚未配置/);
      for (const value of ['file:///tmp', 'http://user:pass@localhost', valid + '?key=secret']) {
        process.env.AILIANKE_TRANSFER_BASE_URL = value;
        assert.throws(employeeSmsGateway);
      }
      process.env.AILIANKE_TRANSFER_BASE_URL = valid;
      await assert.rejects(sendEmployeeSms('13800138000', '0123', { url: 'http://127.0.0.1:1/sms/sendText', templateId: 'SMS_109370005' }));
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
    for (const name of names) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
  }
});
