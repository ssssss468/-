require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const definitions = require('../tests/fixtures/license-approval-definitions.json');
const { buildLicenseApprovalForm, parseApprovalWidgets, approvalFieldDescriptors } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval-form.ts');
const { LicenseApprovalService } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts');
const lark = require('../server/common/lark-openapi.ts');
const regular = definitions[0].widgets;
const openPlatform = definitions[1].widgets;
const actualRegular = require('../tests/fixtures/license-approval-regular-definition.json').widgets;
const startPolicy = require('../server/modules/delivery/legacy/modules/subsystem/license-approval-start-policy.ts').VERIFIED_REGULAR_START_POLICY;
const startIds = new Set(startPolicy.startWritableWidgetIds);
const withStartPermissions = widgets => widgets.map(widget => ({
  ...widget, applicantWritable: startIds.has(widget.id),
  children: widget.children ? withStartPermissions(widget.children) : undefined,
}));
const regularWidgets = withStartPermissions(actualRegular);
const identity = { applyUserName: '隔离测试申请人', createdAt: new Date('2026-12-16T00:00:00Z'), licenseCode: 'ISOLATED-TEST', softwareTypeName: 'ACMS' };
const id = name => regular.find(widget => widget.name === name).id;
const input = () => ({
  pro_name: '隔离测试子系统', service_company: '隔离测试单位', erp_pro_name: '隔离测试合同项目',
  applicant_phone: '13800000000', applicant_organization: '经销商', applicant_dealer_name: '隔离测试经销商',
  check_func: ['ACMS项目上线一点停(3.0)'], follow_up_user_ids: ['user_test'],
  time_range: ['2026-12-16', '2026-12-17'],
  approval_fields: { [id('ERP订单明细')]: [{ [regular.find(widget => widget.name === 'ERP订单明细').children[0].id]: 'ISOLATED-ORDER' }] },
});

test('真实36控件定义构造实际ID/类型/value，省略后续节点结果字段', () => {
  const result = buildLicenseApprovalForm(regular, input(), identity);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  for (const item of result.items) assert(regular.some(widget => widget.id === item.id && widget.type === item.type));
  assert.equal(result.items.find(item => item.id === id('软件类型')).value, 'm5nhmlwv-pxn02hevfr-10');
  assert.deepEqual(result.items.find(item => item.id === id('申请功能')).value, ['m5ypmltf-szqncts8kp-1']);
  assert(!result.items.some(item => [id('授权说明'), id('授权附件')].includes(item.id)));
  assert(!JSON.stringify(result.items).includes('widget_license_code'));
});

test('真实条件区分内部部门/经销商，不向隐藏字段提交残留值', () => {
  const payload = input();
  payload.applicant_organization = '内部人员';
  let result = buildLicenseApprovalForm(regular, payload, identity);
  assert.deepEqual(result.missing, ['部门']);
  payload.applicant_department_ids = ['department_test'];
  result = buildLicenseApprovalForm(regular, payload, identity);
  assert.deepEqual(result.missing, []);
  assert(!result.items.some(item => item.id === id('经销商名称')));
  payload.applicant_organization = '其他';
  result = buildLicenseApprovalForm(regular, payload, identity);
  assert(!result.items.some(item => [id('经销商名称'), id('部门')].includes(item.id)));
});

test('多选条件激活真实支付原因、关联小程序、云车场明细', () => {
  for (const [selection, required] of [
    ['非艾支付渠道申请', '非艾支付渠道申请/进件入口申请原因'],
    ['支付渠道调整申请', '支付渠道调整申请原因'],
    ['【付费】MPGS反向寻车小程序', '关联小程序类型'],
    ['【体验】云托管服务', '云车场通道明细'],
  ]) {
    const result = buildLicenseApprovalForm(regular, { ...input(), check_func: [selection] }, identity);
    assert(result.missing.includes(required), selection);
  }
  const payload = { ...input(), check_func: ['非艾支付渠道申请'] };
  payload.approval_fields[id('非艾支付渠道申请/进件入口申请原因')] = '集团指定支付渠道';
  const result = buildLicenseApprovalForm(regular, payload, identity);
  assert.deepEqual(result.missing, []);
  assert.equal(result.items.find(item => item.id === id('非艾支付渠道申请/进件入口申请原因')).value, 'm99umz6z-rz4z2ic8vod-0');
});

test('身份不能被额外字段替换，未知控件和审批结果输入明确拒绝', () => {
  const payload = input();
  payload.approval_fields[id('艾服务申请人')] = '伪造申请人';
  payload.approval_fields[id('授权说明')] = '伪造授权结果';
  payload.approval_fields.widget_unknown = '旧控件';
  const result = buildLicenseApprovalForm(regular, payload, identity);
  assert.equal(result.items.find(item => item.id === id('艾服务申请人')).value, identity.applyUserName);
  assert(result.errors.some(error => error.includes('由审批或授权办理人')));
  assert(result.errors.some(error => error.includes('控件已变更')));
});

test('不猜默认选项、任意contact、空明细或无效日期', () => {
  const payload = { ...input(), applicant_organization: '0', follow_up_user_ids: 'user_test', time_range: ['2026-12-17', '2026-12-16'] };
  payload.approval_fields[id('ERP订单明细')] = [{}];
  const result = buildLicenseApprovalForm(regular, payload, identity);
  for (const label of ['选项', '飞书用户', '起止日期', '明细']) assert(result.errors.some(error => error.includes(label)), label);
  assert.throws(() => parseApprovalWidgets('{'), /格式无效/);
  assert.throws(() => parseApprovalWidgets([]), /缺少表单/);
});

test('真实22控件开放平台定义独立选项、联系人与条件输入', () => {
  const field = name => openPlatform.find(widget => widget.name === name).id;
  const payload = { ...input(), develop_environment: '测试环境', applicant_organization: '隔离测试部门',
    project_cooperation_mode_name: '设备买卖', apply_file_url: 'https://example.test/isolated.pdf', reached_ten_parks: '否',
    salesperson_user_ids: ['user_sales'], approval_fields: {} };
  const result = buildLicenseApprovalForm(openPlatform, payload, identity);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.items.find(item => item.id === field('软件类型')).value, 'm3yhdrn2-jootg0btll-0');
  assert(!approvalFieldDescriptors(openPlatform).some(widget => widget.name === '是否确认开通'));
});

test('流程按实际名称路由，当前错误参数不能将普通授权送入平台流程', async () => {
  const service = new LicenseApprovalService({}, {});
  service.approvalCodeFor = async type => ['code_platform', 'code_platform', 'code_open', ''][type];
  service.readDefinition = async code => ({ approvalCode: code, approvalName: code === 'code_platform' ? '平台功能申请流程' : '开放平台接口申请', widgets: code === 'code_platform' ? regular : openPlatform });
  assert.equal((await service.definitionFor(2)).approvalCode, 'code_platform');
  assert.equal((await service.definitionFor(3)).approvalCode, 'code_open');
  await assert.rejects(service.definitionFor(0), /缺少匹配/);
  await assert.rejects(service.definitionFor(1), /缺少匹配/);
});

test('实例重试稳定uuid、已进行中复用，原申请人不被办理人替换', async () => {
  let saved = { id: 'apply-isolated', applyTypeCode: 2, applyUser: 'miaoda_test', applyStatus: 0,
    applyPayload: input(), createdAt: identity.createdAt, licenseCode: identity.licenseCode, feishuInstanceCode: null };
  const captures = [];
  let persistenceFails = true;
  const db = {
    select: () => ({ from: () => ({ where: async () => [{ ...saved }] }) }),
    update: () => ({ set: patch => ({ where: async () => {
      if (persistenceFails) throw Error('isolated database interruption');
      saved = { ...saved, ...patch };
    } }) }),
    insert: () => ({ values: async () => {} }),
  };
  const service = new LicenseApprovalService(db, { getBatchLarkUserIds: async () => ['lark_test'] });
  service.definitionFor = async () => ({ approvalCode: 'code_test', approvalName: '平台功能申请流程', widgets: regular });
  const original = lark.callLarkJson;
  lark.callLarkJson = async (context, callback) => callback({ approval: { v4: { instance: {
    create: async payload => { captures.push(payload.data); return { code: 0, data: { instance_code: 'instance_test' } }; },
  } } } });
  try {
    const values = { ...identity };
    await assert.rejects(service.createInstance(saved.id, 2, values, 'miaoda_other', '其他办理人'), /原申请人/);
    await assert.rejects(service.createInstance(saved.id, 2, values, 'miaoda_test', identity.applyUserName), /interruption/);
    persistenceFails = false;
    assert.equal(await service.createInstance(saved.id, 2, values, 'miaoda_test', identity.applyUserName), 'instance_test');
    assert.equal(captures[0].uuid, captures[1].uuid);
    assert.equal(captures[0].uuid.length, 64);
    assert.equal(captures[0].user_id, 'lark_test');
    assert(!('node_approver_user_id_list' in captures[0]));
    assert.equal(await service.createInstance(saved.id, 2, values, 'miaoda_test', identity.applyUserName), 'instance_test');
    assert.equal(captures.length, 2);
  } finally { lark.callLarkJson = original; }
});

test('申请附件重验真实存储并转换审批file code，不能接受UI伪造code', async () => {
  const path = 'software-licenses/miaoda_test/isolated.txt';
  const payload = { file_list: [{ name: 'isolated.txt', filePath: path, url: 'https://ignored.test/stale', size: 4 }] };
  let uploaded;
  const service = new LicenseApprovalService({}, {}, {
    getFileMetadata: async () => ({ filePath: path, metadata: { contentLength: 4 }, downloadURL: 'https://storage.test/current' }),
  });
  const originalCall = lark.callLarkJson, originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    assert.equal(String(url), 'https://storage.test/current');
    assert.equal(options.redirect, 'error');
    return new Response('REAL');
  };
  lark.callLarkJson = async (context, callback) => callback({ request: async request => {
    uploaded = request;
    return { code: 0, data: { code: 'approval_attachment_test' } };
  } });
  try {
    assert.deepEqual(await service.approvalAttachmentCodes(payload, 'miaoda_test'), ['approval_attachment_test']);
    assert.equal(uploaded.url, 'https://www.feishu.cn/approval/openapi/v2/file/upload');
    const body = uploaded.transformRequest[0]().toString();
    for (const value of ['isolated.txt', 'attachment', 'REAL']) assert(body.includes(value), value);
    await assert.rejects(service.approvalAttachmentCodes(payload, 'miaoda_other'), /当前申请人/);
    const trusted = { ...input(), approval_file_codes: ['server_verified_code'] };
    trusted.approval_fields[id('申请文件')] = ['ui_forged_code'];
    const result = buildLicenseApprovalForm(regular, trusted, identity);
    assert.deepEqual(result.items.find(item => item.id === id('申请文件')).value, ['server_verified_code']);
  } finally { lark.callLarkJson = originalCall; global.fetch = originalFetch; }
});

test('撤回只允许原申请人处理PENDING，并使用真实实例原approval_code', async () => {
  let saved = { id: 'apply_test', applyStatus: 1, feishuStatus: 'PENDING', feishuInstanceCode: 'instance_test', applyUser: 'miaoda_test' };
  let written, canceled;
  const db = {
    select: () => ({ from: () => ({ where: async () => [{ ...saved }] }) }),
    update: () => ({ set: patch => ({ where: async () => { written = patch; } }) }),
    insert: () => ({ values: async () => {} }),
  };
  const service = new LicenseApprovalService(db, { getBatchLarkUserIds: async () => ['lark_test'] });
  const original = lark.callLarkJson;
  lark.callLarkJson = async (context, callback) => callback({ approval: { v4: { instance: {
    get: async () => ({ code: 0, data: { approval_code: 'original_definition', status: 'PENDING' } }),
    cancel: async request => { canceled = request.data; return { code: 0 }; },
  } } } });
  try {
    await assert.rejects(service.cancelInstance(saved.id, '他人', 'miaoda_other'), /原申请人/);
    saved.feishuStatus = 'APPROVED';
    await assert.rejects(service.cancelInstance(saved.id, '本人', 'miaoda_test'), /仅审批中/);
    assert.equal(canceled, undefined);
    saved.feishuStatus = 'PENDING';
    await service.cancelInstance(saved.id, '本人', 'miaoda_test');
    assert.equal(canceled.approval_code, 'original_definition');
    assert.equal(canceled.user_id, 'lark_test');
    assert.equal(written.applyStatus, 6);
  } finally { lark.callLarkJson = original; }
});

const normalInput = () => ({
  apply_type: 0, software_type: 0, pro_name: '隔离ACMS子系统', applicant_unit_name: '内部人员',
  apply_user_phone: '13800000000', service_company: '隔离服务单位', resign_type: 0,
  equipment_brand: 1, expire_time: -1, mac_addr: 'AA:BB:CC:DD:EE:FF',
});
const regularId = name => actualRegular.find(widget => widget.name === name).id;

test('已核实真实常规50控件定义与START策略hash一致', () => {
  const { createHash } = require('node:crypto');
  assert.equal(createHash('sha256').update(JSON.stringify(actualRegular)).digest('hex'), startPolicy.definitionHash);
  assert.equal(actualRegular.length, 50);
  const fields = approvalFieldDescriptors(regularWidgets);
  for (const name of ['逾期金额(元)', '逾期账龄', '授权激活码', '授权说明', '授权附件']) {
    assert(!fields.some(field => field.name === name), name);
  }
  const channel = fields.find(field => field.name === '通道明细');
  assert(channel.children.some(field => field.name === 'mac地址'));
  assert(!channel.children.some(field => field.name === '授权附件'));
});

test('真实常规ACMS映射申请类型注册品牌MAC与永久授权，不猜财务或授权结果', () => {
  const result = buildLicenseApprovalForm(regularWidgets, normalInput(), identity);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.items.find(item => item.id === regularId('申请类型')).value, 'm5nhofe4-u7sb50odooj-0');
  assert.equal(result.items.find(item => item.id === regularId('注册类型')).value, 'm5w2c12f-8m4flnqopdh-0');
  assert.equal(result.items.find(item => item.id === regularId('设备品牌')).value, 'm5w2n4bz-4z81cruog2a-0');
  assert.equal(result.items.find(item => item.id === regularId('授权时间')).value, 'm5w3lo8p-5g25d8awqvl-0');
  assert.equal(result.items.find(item => item.id === regularId('mac地址')).value, 'AA:BB:CC:DD:EE:FF');
});

test('真实特批分支仅填实际有效天数与特殊注册，财务后续必填不冒充申请人字段', () => {
  const result = buildLicenseApprovalForm(regularWidgets, { ...normalInput(), apply_type: 1, valid_days: 30 }, identity);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.items.find(item => item.id === regularId('申请类型')).value, 'm5nhofe4-320h141iln8-1');
  assert.equal(result.items.find(item => item.id === regularId('注册类型')).value, 'm5w2ao6w-etbz9gpcasf-1');
  assert.equal(result.items.find(item => item.id === regularId('有效天数')).value, 'm5w2zsp3-q1tmeko9ywn-0');
  assert(!result.items.some(item => item.id === regularId('逾期金额(元)')));
  assert(!result.items.some(item => item.id === regularId('设备品牌')));
  const missing = buildLicenseApprovalForm(regularWidgets, { ...normalInput(), apply_type: 1 }, identity);
  assert(missing.missing.includes('有效天数'));
});

test('真实MPGS/云门禁选项按旧业务ID转label再解析真实value，后续激活码不代填', () => {
  const mpgs = buildLicenseApprovalForm(regularWidgets, { ...normalInput(), mpgsType: 2 }, { ...identity, softwareTypeName: 'MPGS' });
  assert.deepEqual(mpgs.errors, []);
  assert.equal(mpgs.items.find(item => item.id === regularId('MPGS类型')).value, 'mrkaf7jf-g4rzylaqtv-0');
  const cloud = buildLicenseApprovalForm(regularWidgets, { ...normalInput(), cloudAccesstype: 4 }, { ...identity, softwareTypeName: '云门禁' });
  assert.deepEqual(cloud.missing, []);
  assert.deepEqual(cloud.errors, []);
  assert.equal(cloud.items.find(item => item.id === regularId('云门禁类型')).value, 'mrkachip-39j3npccpby-5');
  assert(!cloud.items.some(item => item.id === regularId('mac地址')));
  assert(!cloud.items.some(item => item.id === regularId('授权激活码')));
});

test('真实限时日期区间、P600/P500编号与延期项目明细保留已输入业务值', () => {
  const limited = buildLicenseApprovalForm(regularWidgets, {
    ...normalInput(), expire_time: 0, time_range: ['2026-12-16', '2026-12-18'],
  }, identity);
  assert.deepEqual(limited.errors, []);
  assert.equal(limited.items.find(item => item.id === regularId('DateInterval')).value.interval, 2);
  for (const [software, source, name] of [['P600', 'pro_sno', '项目编号'], ['P500', 'pro_serial', '项目序列号']]) {
    const result = buildLicenseApprovalForm(regularWidgets, { ...normalInput(), [source]: 'ISOLATED-123' }, { ...identity, softwareTypeName: software });
    assert.equal(result.items.find(item => item.id === regularId(name)).value, 'ISOLATED-123');
  }
  const extension = buildLicenseApprovalForm(regularWidgets, {
    ...normalInput(), resign_type: 1, extension_projects: [{ pro_name: '隔离延期项目', park_code: 'ISOLATED-PARK' }],
  }, identity);
  assert.deepEqual(extension.missing, []);
  const row = extension.items.find(item => item.id === regularId('项目信息及车场编码')).value[0];
  assert.equal(row.find(item => item.value === 'ISOLATED-PARK').type, 'input');
  const mainOnly = buildLicenseApprovalForm(regularWidgets, {
    ...normalInput(), resign_type: 1, related_project_name: '瀚天科技城', pro_name: '瀚天科技城',
    park_code: '2KM4QOOX', extension_projects: [],
  }, identity);
  assert.deepEqual(mainOnly.missing, []);
  assert.deepEqual(mainOnly.errors, []);
  const mainRow = mainOnly.items.find(item => item.id === regularId('项目信息及车场编码')).value[0];
  assert.equal(mainRow.find(item => item.value === '瀚天科技城').type, 'input');
  assert.equal(mainRow.find(item => item.value === '2KM4QOOX').type, 'input');
});

test('真实MQTT逐表明细映射，申请通道不预填后续授权附件', () => {
  const payload = {
    ...normalInput(), channel_result: [{ channel_name: '隔离通道', channel_mac: 'MAC-ISOLATED' }],
    mqtt_device_rows: [{ device_code: 'DEVICE-ISOLATED', device_name: '隔离设备', device_unique_code: 'UNIQUE-ISOLATED' }],
    plmp_outbound_rows: [{ material_code: 'MATERIAL-ISOLATED', device_name: '隔离设备', device_unique_code: 'UNIQUE-ISOLATED' }],
  };
  const result = buildLicenseApprovalForm(regularWidgets, payload, { ...identity, softwareTypeName: 'MQTT / 嵌入式' });
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  const row = result.items.find(item => item.id === regularId('通道明细')).value[0];
  assert.equal(row.length, 2);
  assert(!row.some(item => item.type === 'attachmentV2'));
  const incomplete = buildLicenseApprovalForm(regularWidgets, { ...payload, mqtt_device_rows: [] }, { ...identity, softwareTypeName: 'MQTT / 嵌入式' });
  assert(incomplete.missing.includes('MQTT设备明细'));
});

test('真实金额零值可写入，申请人越过START填写财务和结果字段被拒绝', () => {
  const payload = { ...normalInput(), contract_total_amount: 0,
    approval_fields: { [regularId('逾期金额(元)')]: 999, [regularId('授权激活码')]: 'forged' } };
  const result = buildLicenseApprovalForm(regularWidgets, payload, identity);
  const amount = result.items.find(item => item.id === regularId('合同总金额'));
  assert.equal(amount.value, 0);
  assert.equal(amount.currency, 'CNY');
  assert.equal(result.errors.length, 2);
  assert(!result.items.some(item => item.id === regularId('逾期金额(元)')));
});

test('普通审批仅匹配已核实全名和申请类型控件，禁止相似名称猜流程', async () => {
  const service = new LicenseApprovalService({}, {});
  for (const name of ['常规软件授权流程', '艾服务软件授权']) assert.equal(service.definitionMatches(0, name, actualRegular), true);
  assert.equal(service.definitionMatches(1, '常规软件授权流程', actualRegular), true);
  assert.equal(service.definitionMatches(0, '某软件授权流程', actualRegular), false);
  assert.equal(service.definitionMatches(0, '常规软件授权流程', regular), false);
});
