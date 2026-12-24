require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createHash } = require('node:crypto');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { LicenseApprovalService } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts');
const { LicenseCloudChannelService } = require('../server/modules/delivery/legacy/modules/subsystem/license-cloud-channel.service.ts');
const { LicenseSubsystemSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-subsystem-source.service.ts');
const { LicenseApplicantDirectoryService } = require('../server/modules/delivery/legacy/modules/subsystem/license-applicant-directory.service.ts');
const { buildLicenseApprovalForm, parseApprovalWidgets, approvalFieldDescriptors } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval-form.ts');
const { VERIFIED_PLATFORM_START_POLICY, VERIFIED_OPEN_PLATFORM_START_POLICY } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval-start-policy.ts');
const lark = require('../server/common/lark-openapi.ts');
const definitions = require('../tests/fixtures/license-approval-definitions.json');
const req = { userContext: { userId: 'fixture-user', userName: '隔离申请人' } };
const reference = id => ({ subsystem_id: id, subsystem_ref: { source: 'base', id }, software_type: 0 });
const baseInput = () => ({
  ...reference('recMain'), apply_type: 0, resign_type: 0, equipment_brand: 1, expire_time: -1,
  pro_name: '浏览器名称', park_code: '浏览器编码', related_project_id: 'recProject',
  software_system: '停车收费系统', seller_user: '销售夹具', contract_code: 'FIXTURE-CONTRACT',
  service_company: '测试服务单位', mac_addr: 'AA:BB:CC:DD:EE:FF',
});
function sources() {
  const rows = {
    recMain: { record_id: 'recMain', fields: { 业务系统名称: '同名正式子系统', 软件类型: 'ACMS', 业务系统parkcode: 'CANONICAL-MAIN', 所属项目: ['recProject'] } },
    recExtra: { record_id: 'recExtra', fields: { 业务系统名称: '同名正式子系统', 软件类型: 'ACMS', 业务系统parkcode: 'CANONICAL-EXTRA', 所属项目: ['recProject'] } },
  };
  const source = new LicenseSubsystemSourceService({ get: async (table, id) => table === 'projects'
    ? { record_id: id, fields: { 项目名称: '正式项目夹具' } } : rows[id] }, {});
  source.contractFields = async () => ({ seller_user: '销售夹具', contract_code: 'FIXTURE-CONTRACT' });
  return { rows, source };
}
function controller(options = {}) {
  const canonical = sources();
  const state = { writes: 0, launches: 0, preflights: [], channelRequests: [] };
  const cloud = options.cloud || new LicenseCloudChannelService(async (_url, init) => {
    state.channelRequests.push(JSON.parse(init.body).parkCode);
    return Response.json({ code: 20000, data: { recordList: [{ id: 'channel-real', entranceName: '真实通道夹具', customCode: 'CANONICAL-CHANNEL' }] } });
  });
  const api = new LicenseController({
    transaction: async () => { state.writes++; throw Error('unexpected transaction'); },
  }, {
    preflight: async (_type, payload) => { state.preflights.push(payload); return options.preflight || { missing: [], errors: [], fields: [] }; },
    createInstance: async () => { state.launches++; },
  }, canonical.source, { verify: async files => files }, { resolveServiceCompany: async name => name },
    options.applicantDirectory || { searchCurrent: async () => ({ phone: '13800000000', departmentName: '产品部', departments: ['od-fixture'] }) },
    cloud);
  return { api, state, ...canonical };
}
const cloudInput = () => ({
  ...baseInput(), apply_type: 2, service_company: '受控服务单位', time_range: ['2026-12-16', '2026-12-17'],
  check_func: ['【体验】云托管服务'], cloud_channel_ids: ['channel-real'],
  channel_rows: [{ 通道ID: 'forged', 通道名称: '伪造' }],
  approval_channel_rows: [{ 通道ID: 'forged', 通道名称: '伪造' }],
});

test('平台与开放平台同码START策略hash和真实控件一致，后续节点不可申请人填写', async () => {
  const original = lark.callLarkJson;
  try {
    for (const [definition, policy, code, later] of [
      [definitions[0], VERIFIED_PLATFORM_START_POLICY, '561B0EF7-ABF8-4F87-BD06-A5CDDFC3A10E', '日常跟进人员'],
      [definitions[1], VERIFIED_OPEN_PLATFORM_START_POLICY, '673F880C-DFE7-41E1-9C10-29029F56F038', '业务员'],
    ]) {
      const parsed = parseApprovalWidgets(definition.widgets);
      assert.equal(createHash('sha256').update(JSON.stringify(parsed)).digest('hex'), policy.definitionHash);
      assert.equal(createHash('sha256').update(code).digest('hex'), policy.approvalCodeHash);
      lark.callLarkJson = async () => ({ data: { status: 'ACTIVE', approval_name: definition.name, form: JSON.stringify(definition.widgets) } });
      const service = new LicenseApprovalService({}, {});
      const actual = await service.readDefinition(code);
      assert(!approvalFieldDescriptors(actual.widgets).some(field => field.name === later));
      const widget = actual.widgets.find(field => field.name === later);
      const built = buildLicenseApprovalForm(actual.widgets, { approval_fields: { [widget.id]: ['forged'] } }, {});
      assert(!built.missing.includes(later));
      assert(built.errors.some(error => error.includes('由审批或授权办理人')));
      await assert.rejects(service.readDefinition('different-code'), /提交节点字段权限/);
      lark.callLarkJson = async () => ({ data: { status: 'ACTIVE', approval_name: definition.name,
        form: JSON.stringify(definition.widgets.map((field, index) => index ? field : { ...field, required: !field.required })) } });
      await assert.rejects(service.readDefinition(code), /提交节点字段权限/);
    }
  } finally {
    lark.callLarkJson = original;
  }
});

test('预检以正式Base编码读云目录，客户端parkcode与明细无法覆盖', async () => {
  const { api, state } = controller();
  const result = await api.approvalPreflight(cloudInput(), req);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(state.channelRequests, ['CANONICAL-MAIN']);
  assert.deepEqual(state.preflights[0].channel_rows, [{ 通道ID: 'channel-real', 通道名称: '真实通道夹具', 通道编码: 'CANONICAL-CHANNEL' }]);
  assert.deepEqual(state.preflights[0].approval_channel_rows, state.preflights[0].channel_rows);
  assert.equal(state.writes, 0);
  assert.equal(state.launches, 0);
  const directory = await api.cloudChannelOptions('recMain', '0');
  assert.equal(directory.parkCode, 'CANONICAL-MAIN');
  await assert.rejects(api.cloudChannelOptions('recMain', '1'), /不一致/);
});

test('云目录每次重新验证所选ID，过期、外项目、重复与UUID输入不能绕过', async () => {
  const { api, state } = controller();
  for (const ids of [[], ['removed'], ['channel-real', 'channel-real']]) {
    await assert.rejects(api.approvalPreflight({ ...cloudInput(), cloud_channel_ids: ids }, req), /通道/);
    await assert.rejects(api.submit({ ...cloudInput(), cloud_channel_ids: ids }, req), /通道/);
  }
  await assert.rejects(api.approvalPreflight({
    ...cloudInput(), subsystem_id: 'cda3cdca-5fca-4213-a1f2-0554941aec9b', subsystem_ref: undefined,
  }, req), /正式Base/);
  assert.equal(state.writes, 0);
  assert.equal(state.launches, 0);
});

test('延期按正式ID解析，允许不同ID同名，覆盖伪造名称编码且检查主项重复缺码', async () => {
  const { api, rows, state } = controller();
  const payload = { ...baseInput(), software_type: 7, resign_type: 1,
    extension_projects: [{ ...reference('recExtra'), pro_name: '伪造名称', park_code: '伪造编码' }] };
  await api.approvalPreflight(payload, req);
  const actual = state.preflights[0].extension_projects[0];
  assert.equal(actual.pro_name, '同名正式子系统');
  assert.equal(actual.park_code, 'CANONICAL-EXTRA');
  assert.equal(actual['车场编码'], 'CANONICAL-EXTRA');
  for (const invalid of ['手填延期项目', [reference('recMain')], [reference('recExtra'), reference('recExtra')]]) {
    await assert.rejects(api.approvalPreflight({ ...payload, extension_projects: invalid }, req), /延期|主子系统/);
  }
  rows.recExtra.fields.业务系统parkcode = '';
  await assert.rejects(api.approvalPreflight(payload, req), /业务车场编码/);
  assert.equal(state.writes, 0);
});

test('动态来源明细不能用approval_fields覆盖，包括当前有效真实控件ID', () => {
  for (const [name, value] of [
    ['云车场通道明细', [{ 通道ID: 'real', 通道名称: '源名称', 通道编码: 'code' }]],
    ['项目信息及车场编码', [{ pro_name: '源项目', park_code: 'PARK' }]],
  ]) {
    const widget = { id: 'source-table', name, type: 'fieldList', children: [{ id: 'cell', name: name === '云车场通道明细' ? '通道ID' : '项目名称', type: 'input', required: true }] };
    const built = buildLicenseApprovalForm([widget], {
      channel_rows: value, extension_projects: value, approval_fields: { 'source-table': [{ cell: 'forged' }] },
    }, {});
    assert(built.errors.some(error => error.includes('必须通过正式来源选择')));
    assert(!JSON.stringify(built.items).includes('forged'));
  }
});

test('服务端真实审批必填失败发生在事务前，浏览器预检不能成为绕过条件', async () => {
  const { api, state } = controller({ preflight: { missing: ['真实联系方式'], errors: [], fields: [] } });
  await assert.rejects(api.submit(baseInput(), req), /真实联系方式/);
  assert.equal(state.writes, 0);
  assert.equal(state.launches, 0);
  const result = await api.approvalPreflight(baseInput(), req);
  assert.deepEqual(result.missing, ['真实联系方式']);
});

test('当前申请人缺真实飞书身份在预检和写入事务前拒绝，成功映射只用当前身份', async () => {
  const { api, state } = controller();
  const mappedUsers = [];
  let converted = [];
  const service = new LicenseApprovalService({}, { getBatchLarkUserIds: async users => { mappedUsers.push(users); return converted; } });
  service.definitionFor = async () => ({ approvalName: '隔离字段定义', widgets: [{ id: 'applicant', name: '艾服务申请人', type: 'input', required: true }] });
  api.approval = service;
  await assert.rejects(api.approvalPreflight(baseInput(), req), /申请人账号无法关联飞书用户/);
  await assert.rejects(api.submit(baseInput(), req), /申请人账号无法关联飞书用户/);
  await assert.rejects(api.submit({ ...baseInput(), id: 'existing-application' }, req), /申请人账号无法关联飞书用户/);
  assert.equal(state.writes, 0);
  assert.equal(state.launches, 0);
  converted = ['actual-feishu-user'];
  assert.deepEqual((await api.approvalPreflight(baseInput(), req)).missing, []);
  assert(mappedUsers.every(users => users.length === 1 && users[0] === req.userContext.userId));
});

test('成功request_id按本人先复用，目录和新增身份检查故障不会破坏已成功编号', async () => {
  const { api, state } = controller();
  let lookup;
  api.db.select = () => ({ from: () => ({ where: predicate => {
    lookup = predicate;
    return { limit: async () => [{ id: 'existing-application', licenseCode: 'FIXTURE-EXISTING-CODE', applyStatus: 1 }] };
  } }) });
  api.subsystemSource.resolve = async () => { throw Error('controlled source outage'); };
  api.files.verify = async () => { throw Error('controlled storage outage'); };
  api.approval.preflight = async () => { throw Error('controlled identity outage'); };
  const result = await api.submit({ request_id: 'controlled-request-12345' }, req);
  assert.deepEqual(result.data, { id: 'existing-application', license_code: 'FIXTURE-EXISTING-CODE', reused: true });
  const { PgDialect } = require('drizzle-orm/pg-core');
  const query = new PgDialect().sqlToQuery(lookup);
  assert(query.params.includes(req.userContext.userId));
  assert(query.params.includes('controlled-request-12345'));
  await assert.rejects(api.submit({ request_id: 'controlled-request-12345', id: 'another-application' }, req), /对应其他申请/);
  assert.equal(state.writes, 0);
  assert.equal(state.launches, 0);
});

test('预检附件仅内存判断必填，不上传、不接受调用者伪造approval_file_codes', async () => {
  const service = new LicenseApprovalService({}, {}, { getFileMetadata: async () => { throw Error('unexpected file upload'); } });
  service.definitionFor = async () => ({ approvalName: '隔离定义', widgets: [
    { id: 'number', name: '艾服务订单编号', type: 'input', required: true },
    { id: 'file', name: '申请文件', type: 'attachmentV2', required: true },
  ] });
  const empty = await service.preflight(0, { approval_file_codes: ['forged'] }, {});
  assert.deepEqual(empty.missing, ['申请文件']);
  const complete = await service.preflight(0, { file_list: [{ name: '已验证文件' }] }, {});
  assert.deepEqual(complete.missing, []);
  assert.deepEqual(complete.errors, []);
});

test('历史UUID重发仍可读取原单，但云通道必须按原单真实编码重新取数', async () => {
  const { api, state } = controller();
  const legacy = 'cda3cdca-5fca-4213-a1f2-0554941aec9b';
  const row = { subsystemId: legacy, proName: '历史子系统', parkCode: 'HISTORICAL-PARK', applyPayload: {} };
  const checked = await api.checkedSources({
    ...cloudInput(), subsystem_id: legacy, subsystem_ref: undefined, park_code: 'browser-injected',
  }, row);
  assert.equal(checked.legacyId, legacy);
  assert.deepEqual(state.channelRequests, ['HISTORICAL-PARK']);
  await assert.rejects(api.checkedSources({
    ...cloudInput(), subsystem_id: legacy, subsystem_ref: undefined, cloud_channel_ids: ['forged'],
  }, row), /已移除/);
});

test('申请人联系方式和部门读取当前飞书身份，并拒绝手填身份注入', async () => {
  const savedAppId = process.env.LARK_APP_ID;
  process.env.LARK_APP_ID = 'cli_fixture';
  const calls = [];
  const service = new LicenseApplicantDirectoryService({
    search: { search: async input => {
      calls.push(['search', input]);
      return { result: { userResult: { items: [
        { userID: 'fixture-other', department: { name: { zh_cn: '错误部门' } } },
        { miaodaUserID: 'fixture-user', department: { name: { zh_cn: '产品部' } } },
      ] } } };
    } },
  }, { getBatchOpenIds: async ids => {
    calls.push(['convert', ids]);
    return ['ou_fixture_app_user'];
  } });
  const original = lark.callLarkJson;
  try {
    lark.callLarkJson = async () => { throw Error('controlled contact scope denied'); };
    await assert.rejects(service.searchCurrent('fixture-user', '隔离申请人'), /contact scope denied/);
    assert.deepEqual(calls.at(-1), ['convert', ['fixture-user']]);
    lark.callLarkJson = async (context, run) => {
      assert.equal(context.operation, 'contact.user.get');
      return run({ contact: { v3: { user: { get: async request => {
        assert.equal(request.path.user_id, 'ou_fixture_app_user');
        assert.equal(request.params.user_id_type, 'open_id');
        return { code: 0, data: { user: { mobile: '13400000000', department_ids: ['od-product'] } } };
      } } } } });
    };
    const applicant = await service.searchCurrent('fixture-user', '隔离申请人');
    assert.deepEqual(applicant, { phone: '13400000000', departmentName: '产品部', departments: ['od-product'] });
    const { api, state } = controller();
    api.applicantDirectory = { searchCurrent: async () => applicant };
    await api.approvalPreflight(baseInput(), req);
    const payload = state.preflights.at(-1);
    assert.equal(payload.applicant_phone, '13400000000');
    assert.equal(payload.applicant_department_name, '产品部');
    assert.deepEqual(payload.applicant_department_ids, ['od-product']);
  } finally {
    if (savedAppId === undefined) delete process.env.LARK_APP_ID;
    else process.env.LARK_APP_ID = savedAppId;
    lark.callLarkJson = original;
  }
});

test('云目录优先新配置兼容旧配置，业务失败与重复目录明确失败', async () => {
  const names = ['LICENSE_LEGACY_READ_BASE_URL', 'LICENSE_LEGACY_READ_TOKEN', 'AISERVICE_LICENSE_COMPANY_BASE_URL', 'AISERVICE_LICENSE_COMPANY_TOKEN'];
  const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    Object.assign(process.env, {
      LICENSE_LEGACY_READ_BASE_URL: 'https://new.example.test/api/',
      LICENSE_LEGACY_READ_TOKEN: 'new-fixture-token',
      AISERVICE_LICENSE_COMPANY_BASE_URL: 'https://old.example.test/api',
      AISERVICE_LICENSE_COMPANY_TOKEN: 'old-fixture-token',
    });
    let request;
    let body = { code: 20000, data: { recordList: [{ id: 7, entranceName: '通道夹具', customCode: 'CHANNEL' }] } };
    const service = new LicenseCloudChannelService(async (url, init) => { request = { url, init }; return Response.json(body); });
    const result = await service.list('FORMAL-PARK');
    assert.equal(request.url, 'https://new.example.test/api/admin/license_apply/get_channel_info');
    assert.equal(request.init.headers['X-Token'], 'new-fixture-token');
    assert.deepEqual(JSON.parse(request.init.body), { parkCode: 'FORMAL-PARK' });
    assert.equal(result.channels[0].id, '7');
    delete process.env.LICENSE_LEGACY_READ_BASE_URL;
    delete process.env.LICENSE_LEGACY_READ_TOKEN;
    await service.list('FORMAL-PARK');
    assert.equal(request.url, 'https://old.example.test/api/admin/license_apply/get_channel_info');
    assert.equal(request.init.headers['X-Token'], 'old-fixture-token');
    body = { code: 40001, data: { recordList: [{ id: 'stale' }] } };
    await assert.rejects(service.list('FORMAL-PARK'), /业务请求未成功/);
    body = { code: 20000, data: { recordList: [{ id: 'duplicate' }, { id: 'duplicate' }] } };
    await assert.rejects(service.list('FORMAL-PARK'), /重复ID/);
    body = { code: 20000, data: { recordList: [] } };
    await assert.rejects(service.list('FORMAL-PARK'), /没有可选/);
  } finally {
    for (const name of names) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  }
});
