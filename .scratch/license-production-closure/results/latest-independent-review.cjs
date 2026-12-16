const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '../../..');
require(path.join(root, 'scripts/register-server-ts.cjs'));
const { getTableName } = require(path.join(root, 'node_modules/drizzle-orm'));
const { PgDialect } = require(path.join(root, 'node_modules/drizzle-orm/pg-core'));
const product = name => require(path.join(root, 'server/modules/delivery/legacy/modules/subsystem', name + '.ts'));
const { LicenseController } = product('license.controller');
const { LicenseSubsystemSourceService } = product('license-subsystem-source.service');
const { LicenseCloudChannelService } = product('license-cloud-channel.service');
const { LicenseInputSourceService } = product('license-input-source.service');
const { buildLicenseApprovalForm, approvalFieldDescriptors } = product('license-approval-form');
const policy = product('license-approval-start-policy');
const lark = require(path.join(root, 'server/common/lark-openapi.ts'));
const databaseScript = fs.readFileSync(path.join(root, 'scripts/check-license-results.cjs'), 'utf8');
const adapter = databaseScript.slice(databaseScript.indexOf('function database(seed = []) {'), databaseScript.indexOf('\nconst common ='));
const database = new Function('getTableName', 'PgDialect', 'randomUUID', `${adapter}\nreturn database;`)(
  getTableName, PgDialect, crypto.randomUUID);
const findings = [];
const req = { userContext: { userId: 'isolated-owner', userName: '隔离审查人' } };
const common = {
  apply_type: 0, software_type: 0, seller_user: '隔离销售', pro_name: '主子系统',
  subsystem_id: 'recMain', subsystem_ref: { source: 'base', id: 'recMain' },
  service_company: '隔离单位', contract_code: 'ISOLATED-CONTRACT',
  resign_type: 0, expire_time: -1, equipment_brand: 1, mac_addr: '00:11:22:33:44:55',
};
const rows = {
  recMain: { record_id: 'recMain', fields: { '所属项目': ['recProject'], '业务系统名称': '正式主子系统', '软件类型': 'ACMS', '业务系统parkcode': 'OFFICIAL-MAIN' } },
  recOther: { record_id: 'recOther', fields: { '所属项目': ['recProject'], '业务系统名称': '正式延期子系统', '软件类型': 'ACMS', '业务系统parkcode': 'OFFICIAL-OTHER' } },
  recMissing: { record_id: 'recMissing', fields: { '所属项目': ['recProject'], '业务系统名称': '缺业务编码', '软件类型': 'ACMS', '来源parkcode': 'FORBIDDEN-SOURCE-CODE' } },
  recProject: { record_id: 'recProject', fields: { '项目名称': '正式所属项目' } },
};
const source = new LicenseSubsystemSourceService({ get: async (_table, id) => rows[id] }, {});
const cloudRequests = [];
const cloud = new LicenseCloudChannelService(async (_url, request) => {
  cloudRequests.push(JSON.parse(request.body));
  return { ok: true, json: async () => ({ code: 20000, data: { recordList: [{ id: 'official-channel', entranceName: '正式云通道', customCode: 'GATE-01' }] } }) };
});
const files = { verify: async items => items };
const approval = {
  preflight: async () => ({ missing: [], errors: [] }),
  createInstance: async () => {},
};
async function check(name, run) {
  try { await run(); findings.push({ name, pass: true }); }
  catch (error) { findings.push({ name, pass: false, error: error.message }); }
}
async function main() {
  await check('SDK openDepartmentID直通，无明细API依赖', async () => {
    const original = lark.callLarkJson;
    let fallback = 0;
    lark.callLarkJson = async () => { fallback++; throw new Error('unexpected fallback'); };
    try {
      const input = new LicenseInputSourceService({}, { search: { search: async () => ({ result: {
        departmentResult: { items: [{ departmentID: 'internal-only', openDepartmentID: 'od-isolated-valid', name: { zh_cn: '正式部门' } }] },
      } }) } }, {});
      const result = await input.approvalDirectory('department', '正式');
      assert.deepEqual(result.items, [{ value: 'od-isolated-valid', label: '正式部门' }]);
      assert.equal(fallback, 0);
      const form = buildLicenseApprovalForm([{ id: 'dept', name: '部门', type: 'department', required: true }],
        { approval_fields: { dept: result.items.map(item => item.value) } }, { applyUserName: '隔离' });
      assert.deepEqual(form.items[0].value, [{ open_id: 'od-isolated-valid' }]);
      assert.deepEqual(form.errors, []);
    } finally { lark.callLarkJson = original; }
  });
  const api = new LicenseController(database(), approval, source, files, { resolveServiceCompany: async name => name }, cloud);
  await check('真实Base解析覆盖客户端云parkcode并真实云服务重查ID', async () => {
    const result = await api.checkedSources({ ...common, apply_type: 2, check_func: ['【体验】云托管服务'],
      park_code: 'FORGED', cloud_channel_ids: ['official-channel'],
      approval_channel_rows: [{ '通道ID': 'FORGED' }] });
    assert.equal(cloudRequests.at(-1).parkCode, 'OFFICIAL-MAIN');
    assert.equal(result.payload.channel_rows[0]['通道ID'], 'official-channel');
    assert.equal(result.payload.approval_channel_rows[0]['通道名称'], '正式云通道');
  });
  await check('云通道失效、重复和对象伪造均拒绝', async () => {
    for (const ids of [['removed'], ['official-channel', 'official-channel'], [{ id: 'official-channel' }]]) {
      await assert.rejects(api.checkedSources({ ...common, apply_type: 2, check_func: ['【体验】云托管服务'], cloud_channel_ids: ids }));
    }
  });
  await check('延期正式来源快照覆盖客户端值，拒绝主项/重复/来源parkcode替代', async () => {
    const extension = { ...common, subsystem_id: 'recOther', subsystem_ref: { source: 'base', id: 'recOther' }, pro_name: 'FORGED', park_code: 'FORGED' };
    const result = await api.checkedSources({ ...common, resign_type: 1, extension_projects: [extension] });
    assert.equal(result.payload.extension_projects[0].pro_name, '正式延期子系统');
    assert.equal(result.payload.extension_projects[0].park_code, 'OFFICIAL-OTHER');
    for (const selected of [[common], [extension, extension], [{ ...extension, subsystem_id: 'recMissing', subsystem_ref: { source: 'base', id: 'recMissing' } }]]) {
      await assert.rejects(api.checkedSources({ ...common, resign_type: 1, extension_projects: selected }));
    }
  });
  await check('云与延期approval_fields覆写被真实mapper拒绝，canonical仍保留', async () => {
    for (const [name, key, field] of [
      ['云车场通道明细', 'channel_rows', '通道ID'], ['项目信息及车场编码', 'extension_projects', '项目名称'],
    ]) {
      const built = buildLicenseApprovalForm([{ id: 'trusted', name, type: 'fieldList', required: true,
        children: [{ id: 'child', name: field, type: 'input', required: true }] }],
        { [key]: [{ [field]: 'OFFICIAL' }], approval_fields: { trusted: [{ [field]: 'FORGED' }] } }, { applyUserName: '隔离' });
      assert.match(built.errors.join(''), /正式来源/);
      assert.equal(built.items[0].value[0][0].value, 'OFFICIAL');
    }
  });
  await check('当前START policy平台日常跟进不进入申请人字段', async () => {
    const snapshotFile = 'C:/Users/AZP-G0568/.codex/worktrees/ais-license-form-complete/aiservice-src/scripts/fixtures/license-canonical-widgets.json';
    const snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8')).find(item => item.kind === 'platform');
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(snapshot.widgets)).digest('hex'), policy.VERIFIED_PLATFORM_START_POLICY.definitionHash);
    const annotate = fields => fields.map(field => ({ ...field,
      applicantWritable: policy.VERIFIED_PLATFORM_START_POLICY.startWritableWidgetIds.includes(field.id),
      children: field.children ? annotate(field.children) : undefined,
    }));
    const descriptors = approvalFieldDescriptors(annotate(snapshot.widgets));
    assert.equal(descriptors.some(field => field.name === '日常跟进人员'), false);
    assert.equal(descriptors.some(field => field.name === '云车场通道明细'), true);
  });
  await check('预检缺必填，submit在事务前拒绝零insert', async () => {
    const db = database();
    let transactions = 0;
    db.transaction = async () => { transactions++; throw new Error('unexpected transaction'); };
    const rejecting = new LicenseController(db, {
      preflight: async (_applyType, payload) => buildLicenseApprovalForm([
        { id: 'phone', name: '艾服务申请人联系方式', type: 'input', required: true },
      ], payload, { applyUserName: '隔离' }),
    }, source, files, { resolveServiceCompany: async name => name }, cloud);
    const preflight = await rejecting.approvalPreflight(common, req);
    assert.deepEqual(preflight.missing, ['艾服务申请人联系方式']);
    await assert.rejects(rejecting.submit(common, req), /联系方式/);
    assert.equal(transactions, 0);
    assert.equal(db.tables.dly_license_apply.length, 0);
  });
  await check('已完成request_id重试在目录故障时仍复用原编号', async () => {
    const requestId = crypto.randomUUID();
    const db = database([{ id: 'saved-id', licenseCode: 'SAVED-LICENSE', applyStatus: 3,
      applyUser: req.userContext.userId, createdBy: req.userContext.userId,
      applyPayload: { ...common, request_id: requestId } }]);
    let resolveCalls = 0;
    const retryApi = new LicenseController(db, approval, {
      resolve: async () => { resolveCalls++; throw new Error('ISOLATED_BASE_UNAVAILABLE'); },
    }, files, { resolveServiceCompany: async name => name }, cloud);
    const result = await retryApi.submit({ ...common, request_id: requestId }, req);
    assert.equal(result.data.id, 'saved-id');
    assert.equal(result.data.license_code, 'SAVED-LICENSE');
    assert.equal(resolveCalls, 0);
  });
  await check('成功重试无需重验新表单/外部身份，跨owner和跨申请标识不得复用', async () => {
    const requestId = crypto.randomUUID();
    const db = database([{ id: 'saved-owner-id', licenseCode: 'SAVED-OWNER-LICENSE', applyStatus: 1,
      applyUser: req.userContext.userId, createdBy: req.userContext.userId,
      applyPayload: { ...common, request_id: requestId } }]);
    let externalCalls = 0;
    const blocked = async () => { externalCalls++; throw new Error('ISOLATED_EXTERNAL_UNAVAILABLE'); };
    const retryApi = new LicenseController(db, { preflight: blocked, createInstance: blocked },
      { resolve: blocked }, { verify: blocked }, { resolveServiceCompany: blocked }, cloud);
    const result = await retryApi.submit({ request_id: requestId }, req);
    assert.equal(result.data.id, 'saved-owner-id');
    assert.equal(result.data.reused, true);
    assert.equal(externalCalls, 0);
    await assert.rejects(retryApi.submit({ request_id: requestId, id: 'another-application' }, req), /其他申请/);
    assert.equal(externalCalls, 0);
    await assert.rejects(retryApi.submit({ request_id: requestId }, {
      userContext: { userId: 'another-owner', userName: '其他用户' },
    }), /申请类型/);
    assert.equal(externalCalls, 0);
    assert.equal(db.tables.dly_license_apply.length, 1);
  });
  await check('真实controller修改重提拒绝非owner，拒绝同owner审批中换request_id', async () => {
    const db = database([{ id: 'edit-owner-id', licenseCode: 'EDIT-SAVED', applyStatus: 1,
      applyUser: req.userContext.userId, createdBy: req.userContext.userId,
      applyPayload: { ...common, request_id: crypto.randomUUID() } }]);
    const editApi = new LicenseController(db, approval, source, files, { resolveServiceCompany: async name => name }, cloud);
    await assert.rejects(editApi.submit({ ...common, id: 'edit-owner-id', request_id: crypto.randomUUID() }, {
      userContext: { userId: 'another-owner', userName: '其他用户' },
    }), /原申请人/);
    await assert.rejects(editApi.submit({ ...common, id: 'edit-owner-id', request_id: crypto.randomUUID() }, req), /已拒绝|已撤回/);
    assert.equal(db.tables.dly_license_flow_log.length, 0);
    assert.equal(db.tables.dly_license_apply[0].applyStatus, 1);
  });
  const sourceFiles = [
    'server/modules/delivery/legacy/modules/subsystem/license.controller.ts',
    'server/modules/delivery/legacy/modules/subsystem/license-approval-form.ts',
    'server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts',
    'server/modules/delivery/legacy/modules/subsystem/license-approval-start-policy.ts',
    'client/src/delivery/legacy/pages/licenses/LicenseCreateForm.tsx',
    'client/src/delivery/legacy/pages/licenses/LicensePage.tsx',
  ];
  const result = { at: new Date().toISOString(),
    mode: 'current TypeScript classes and methods; only database/Base/HTTP/identity boundaries isolated; no production writes or network',
    findings, hashes: Object.fromEntries(sourceFiles.map(file => [file,
      crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')])) };
  fs.writeFileSync(path.join(__dirname, 'latest-independent-review.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
