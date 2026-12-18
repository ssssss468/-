require('../../scripts/register-server-ts.cjs');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const env = require('dotenv').parse(fs.readFileSync('D:/workbuddy数据/艾服务开发/aiservice-src/.env.local'));
if (env.LARK_APP_ID !== 'cli_a576adb79db8500b') throw Error('Unexpected production app');
process.env.LARK_APP_ID = env.LARK_APP_ID;
process.env.LARK_APP_SECRET = env.LARK_APP_SECRET;
process.env.FORCE_FRAMEWORK_ENVIRONMENT = 'online';
const { LicenseApprovalService } = require('../../server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts');
const cli = path.join(process.env.USERPROFILE, '.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe');
const raw = cp.execFileSync(cli, ['apps', '+db-execute', '--app-id', 'app_17jva2s4uvj', '--environment', 'online', '--sql',
  "SELECT param_key,param_value FROM dly_sys_param WHERE param_key IN ('license_approval_code_regular','license_approval_code_platform','license_approval_code_open_platform')", '--yes'],
{ encoding: 'utf8', windowsHide: true });
const response = JSON.parse(raw);
if (!response.ok) throw Error('Unable to read approval configuration');
const keys = ['license_approval_code_regular', 'license_approval_code_regular', 'license_approval_code_platform', 'license_approval_code_open_platform'];
const service = new LicenseApprovalService({}, {});
service.approvalCodeFor = async type => response.data.find(row => row.param_key === keys[type])?.param_value ?? '';
(async () => {
  const results = [];
  for (const type of [0, 1, 2, 3]) {
    const definition = await service.definitionFields(type);
    const preflight = await service.preflight(type, { apply_type: type }, { applyUserName: '' });
    results.push({
      applyType: type, approvalName: definition.approvalName, fields: definition.fields.length,
      missingFields: preflight.missing, errors: preflight.errors,
    });
  }
  const result = { at: new Date().toISOString(), mode: 'Actual production definition GET and new service preflight; no instances or uploads', results };
  fs.writeFileSync(path.join(__dirname, 'live-definition-verification.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
