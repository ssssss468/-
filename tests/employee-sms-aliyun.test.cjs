require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { PgDialect } = require('drizzle-orm/pg-core');
const root = path.resolve(__dirname, '..');
const calls = [];
let responseCode = 'OK';
let rejected = false;
class FakeClient {
  constructor(config) { this.config = config; }
  async sendSms(request) {
    calls.push({ request, endpoint: this.config.endpoint });
    if (rejected) throw Object.assign(new Error('isolated failure'), { code: 'InvalidAccessKeyId.NotFound' });
    return { body: { code: responseCode } };
  }
}
const modules = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (modules.has(file)) return modules.get(file).exports;
  const m = new Module(file, module); modules.set(file, m); m.paths = module.paths;
  m.require = name => name === 'node:crypto' ? { ...require(name), randomInt: () => 123 } :
    name === '@alicloud/dysmsapi20170525' ? {
      default: FakeClient, SendSmsRequest: class { constructor(value) { Object.assign(this, value); } },
    } :
    name.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(file), name + '.ts'))) : require(name);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true,
    emitDecoratorMetadata: true, esModuleInterop: false,
  } }).outputText, file);
  return m.exports;
}

test('员工阿里云直连发送与验证码激活', async t => {
  const names = ['AISERVICE_SMS_ACCESS_KEY_ID', 'AISERVICE_SMS_ACCESS_KEY_SECRET',
    'AISERVICE_SMS_SIGN', 'AISERVICE_SMS_TEMPLATE', 'AISERVICE_CUSTOMER_SESSION_SECRET', 'AILIANKE_TRANSFER_BASE_URL'];
  const before = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, {
    AISERVICE_SMS_ACCESS_KEY_ID: 'isolated-key', AISERVICE_SMS_ACCESS_KEY_SECRET: 'isolated-secret',
    AISERVICE_SMS_SIGN: '一点停', AISERVICE_SMS_TEMPLATE: 'SMS_109370005',
    AISERVICE_CUSTOMER_SESSION_SECRET: 'isolated-session-secret-with-at-least-32-characters',
    AILIANKE_TRANSFER_BASE_URL: 'invalid-private-gateway',
  });
  const { CustomerSms } = load('server/modules/work-orders/customer-sms.ts');
  const { employeeSmsGatewayStatus } = load('server/modules/work-orders/employee-sms-gateway.ts');
  const dialect = new PgDialect();
  let active = false, reserved = true;
  const queries = [];
  const sms = new CustomerSms({ async execute(statement) {
    const query = dialect.sqlToQuery(statement); queries.push(query);
    if (query.sql.includes('INSERT INTO')) { active = false; return reserved ? [{ phone_key: query.params[0] }] : []; }
    if (query.sql.includes('SET active = true')) { active = true; return []; }
    throw Error('Unexpected SQL');
  } });
  try {
    await t.test('四位前导零、真实签名模板参数并绕过不可达私网', async () => {
      assert.equal(await sms.send('13800138000', 'employee'), true);
      assert.equal(active, true);
      assert.equal(calls.at(-1).endpoint, 'dysmsapi.aliyuncs.com');
      assert.deepEqual({ ...calls.at(-1).request }, {
        phoneNumbers: '13800138000', signName: '一点停', templateCode: 'SMS_109370005',
        templateParam: '{"name":"0123"}',
      });
      assert(!JSON.stringify(queries).includes('0123'));
    });
    await t.test('阿里云拒绝和网络失败不激活验证码', async () => {
      for (const code of ['isv.BUSINESS_LIMIT_CONTROL', 'isv.SMS_SIGNATURE_ILLEGAL', undefined]) {
        responseCode = code;
        await assert.rejects(sms.send('13800138000', 'employee'), /短信发送暂不可用/);
        assert.equal(active, false);
      }
      rejected = true;
      await assert.rejects(sms.send('13800138000', 'employee'), /短信发送暂不可用/);
      assert.equal(active, false);
      rejected = false; responseCode = 'OK';
    });
    await t.test('限流不发短信，客户独立验证码仍为六位', async () => {
      const count = calls.length; reserved = false;
      assert.equal(await sms.send('13800138000', 'employee'), false);
      assert.equal(calls.length, count); reserved = true;
      assert.equal(await sms.send('13800138000', 'customer'), true);
      assert.equal(calls.at(-1).request.templateParam, '{"name":"000123"}');
    });
    await t.test('诊断标明阿里云配置，不将配置等同实发或收码', async () => {
      const count = calls.length;
      assert.deepEqual(await employeeSmsGatewayStatus(), {
        configured: true, provider: 'aliyun', transportReachable: null, templateId: 'SMS_109370005',
      });
      assert.equal(calls.length, count);
    });
  } finally {
    for (const name of names) if (before[name] === undefined) delete process.env[name]; else process.env[name] = before[name];
  }
});
