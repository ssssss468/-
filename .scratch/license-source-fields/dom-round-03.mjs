import { writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const name = 'license-source-fields-dom-20261216';
const entry = (await listTaskSpaces()).find(s => s.name === name);
const task = entry ? await useTaskSpace(name) : await createTaskSpace(name);
const page = task.page('p1');
await page.goto('http://[::1]:5198/license-dom.html');
await page.waitForFunction(() => Boolean(window.__isolatedLicenseReady && document.querySelector('form')), undefined, { timeout: 10000 });

const source = JSON.parse(readFileSync('C:/Users/AZP-G0568/.codex/worktrees/ais-construction-exec-spec/aiservice-src/.scratch/data-flow-closure/results/approval-config-readonly.json', 'utf8'));
const regularDefinition = source.approvals.find(a => a.key === 'license_approval_code_regular');
const platformDefinition = source.approvals.find(a => a.key === 'license_approval_code_platform');
assert.equal(regularDefinition.httpStatus, 200);
assert.equal(regularDefinition.code, 0);
assert.equal(regularDefinition.definitionStatus, 'ACTIVE');
assert.equal(platformDefinition.httpStatus, 200);
assert.equal(platformDefinition.code, 0);
assert.equal(platformDefinition.definitionStatus, 'ACTIVE');
const externalLabels = {};
for (const definition of [regularDefinition, platformDefinition]) {
  for (const widget of definition.widgetLabels) externalLabels[`${definition.key}:${widget.name}`] = (Array.isArray(widget.options) ? widget.options : []).map(o => o.text);
}

const initial = await page.evaluate(() => ({
  ready: Boolean(window.__isolatedLicenseReady),
  applyValue: document.querySelector('#apply_type')?.value ?? '',
  applicantUnitRole: document.querySelector('#applicant_unit_name')?.getAttribute('role') ?? '',
  labels: [...document.querySelectorAll('.ant-form-item-label label')].map(node => node.textContent?.trim() ?? ''),
  submitText: [...document.querySelectorAll('form button')].find(node => node.textContent?.includes('提交申请'))?.textContent?.trim() ?? '',
  requests: [...(window.__licenseRequests ?? [])],
}));

await page.evaluate(() => {
  document.querySelector('#apply_type')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
});
await page.waitForFunction(() => [...document.querySelectorAll('.ant-select-item-option')]
  .some(node => node.textContent?.trim() === '常规软件授权'), undefined, { timeout: 5000 });
const applyOptions = await page.evaluate(() => [...document.querySelectorAll('.ant-select-item-option')]
  .filter(node => !node.closest('.ant-select-dropdown')?.classList.contains('ant-select-dropdown-hidden'))
  .map(node => node.textContent?.trim() ?? ''));
assert.deepEqual(applyOptions, ['常规软件授权', '特批授权', '平台功能申请']);

await page.evaluate(() => {
  const formElement = document.querySelector('form');
  const fiberKey = Object.keys(formElement).find(key => key.startsWith('__reactFiber$'));
  let fiber = formElement[fiberKey];
  let form;
  while (fiber && !form) {
    form = fiber.memoizedProps?.form;
    fiber = fiber.return;
  }
  if (!form) throw Error('Antd form instance not found');
  form.setFieldsValue({
    apply_type: 0,
    applicant_unit_name: '内部人员',
    check_func: ['非艾支付渠道申请', '支付渠道调整申请'],
  });
});
await page.waitForFunction(() => {
  const selectedText = (id) => document.getElementById(id)?.closest('.ant-select')
    ?.querySelector('.ant-select-content')?.getAttribute('title') ?? '';
  return selectedText('apply_type') === '常规软件授权'
  && selectedText('applicant_unit_name') === '内部人员'
  && Boolean(document.querySelector('#channel_apply_reason'))
  && Boolean(document.querySelector('#channel_adjust_reason'));
}, undefined, { timeout: 5000 });

const openAndReadOptions = async (fieldId, expectedCount) => {
  await page.evaluate((id) => {
    document.getElementById(id)?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
  }, fieldId);
  await page.waitForFunction((id) => {
    return document.activeElement?.id === id
      && [...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')]
        .some(dropdown => dropdown.querySelector('.ant-select-item-option'));
  }, fieldId, { timeout: 5000 });
  await page.waitForFunction((count) => {
    const listId = document.activeElement?.getAttribute('aria-controls');
    const dropdown = listId ? document.getElementById(listId)?.closest('.ant-select-dropdown') : null;
    return dropdown?.querySelectorAll('.ant-select-item-option').length >= count;
  }, expectedCount, { timeout: 5000 });
  return page.evaluate(() => {
    const listId = document.activeElement?.getAttribute('aria-controls');
    const dropdown = listId ? document.getElementById(listId)?.closest('.ant-select-dropdown') : null;
    return [...(dropdown?.querySelectorAll('.ant-select-item-option') ?? [])]
    .map(node => node.textContent?.trim() ?? '');
  });
};
const unitOptions = await openAndReadOptions('applicant_unit_name', externalLabels['license_approval_code_regular:艾服务申请人所属部门/单位信息'].length);
const applyReasonOptions = await openAndReadOptions('channel_apply_reason', externalLabels['license_approval_code_regular:非艾支付渠道申请/进件入口申请原因'].length);
const adjustReasonOptions = await openAndReadOptions('channel_adjust_reason', externalLabels['license_approval_code_regular:支付渠道调整申请原因']
  .filter(option => option !== '其他').length);
assert.deepEqual(unitOptions, externalLabels['license_approval_code_regular:艾服务申请人所属部门/单位信息']);
assert.deepEqual(applyReasonOptions, externalLabels['license_approval_code_regular:非艾支付渠道申请/进件入口申请原因']);
const externalAdjustOptions = externalLabels['license_approval_code_regular:支付渠道调整申请原因'];
const expectedAdjustOptions = externalAdjustOptions.filter(option => option !== '其他');
assert.deepEqual(adjustReasonOptions, expectedAdjustOptions);
assert.equal(adjustReasonOptions.includes('其他'), false);

await page.evaluate(() => {
  const setNativeValue = (id, value) => {
    const input = document.getElementById(id);
    const proto = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  setNativeValue('dealer_name', '真实经销商');
  setNativeValue('applicant_contact', '13800000000');
  setNativeValue('authorization_description', '真实授权说明');
  [...document.querySelectorAll('form button')].find(button => button.textContent?.includes('提交申请'))?.click();
});
await page.waitForFunction(() => Boolean(document.querySelector('.ant-form-item-explain-error')), undefined, { timeout: 5000 });
const regular = await page.evaluate(() => ({
  applyValue: document.getElementById('apply_type')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  applicantUnitValue: document.getElementById('applicant_unit_name')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  channelApplyValue: document.getElementById('channel_apply_reason')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  channelAdjustValue: document.getElementById('channel_adjust_reason')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  departmentVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '部门'),
  followUpVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '日常跟进人员'),
  platformFieldsVisible: ['业务员（平台账号）', '是否达到10个车场', '是否确认开通'].some(label => [...document.querySelectorAll('.ant-form-item-label label')]
    .some(node => node.textContent?.trim() === label)),
  fullWidthApplyReasonPresent: Boolean(document.body.textContent?.includes('私户，开PP支付/小微')),
  distinctAdjustReasonPresent: Boolean(document.body.textContent?.includes('开通微信、支付宝无感')),
  errors: [...document.querySelectorAll('.ant-form-item-explain-error')].map(node => node.textContent?.trim() ?? ''),
  submits: window.__licenseSubmits ?? 0,
  submitRequests: (window.__licenseRequests ?? []).filter(url => url.includes('/submit')),
}));

await page.evaluate(() => {
  const formElement = document.querySelector('form');
  const fiberKey = Object.keys(formElement).find(key => key.startsWith('__reactFiber$'));
  let fiber = formElement[fiberKey];
  let form;
  while (fiber && !form) {
    form = fiber.memoizedProps?.form;
    fiber = fiber.return;
  }
  if (!form) throw Error('Antd form instance not found');
  form.setFieldsValue({
    apply_type: 2,
    applicant_unit_name: undefined,
    applicant_departments: undefined,
    dealer_name: undefined,
    follow_up_contact_ids: undefined,
    check_func: undefined,
    channel_apply_reason: undefined,
    channel_adjust_reason: undefined,
    meets_ten_parks: '否',
    confirmed_open: '是',
  });
});
await page.waitForFunction(() => {
  const selectedText = (id) => document.getElementById(id)?.closest('.ant-select')
    ?.querySelector('.ant-select-content')?.getAttribute('title') ?? '';
  return selectedText('apply_type') === '平台功能申请'
  && document.querySelector('#applicant_unit_name')?.getAttribute('role') === null
  && [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '业务员（平台账号）')
  && Boolean(document.getElementById('meets_ten_parks'))
  && Boolean(document.getElementById('confirmed_open'));
}, undefined, { timeout: 5000 });
const platformTenOptions = await openAndReadOptions('meets_ten_parks', externalLabels['license_approval_code_platform:是否达到10个车场'].length);
assert.deepEqual(platformTenOptions, externalLabels['license_approval_code_platform:是否达到10个车场']);

await page.evaluate(() => {
  const input = document.getElementById('applicant_unit_name');
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(input, '按生产审批填写单位');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  [...document.querySelectorAll('form button')].find(button => button.textContent?.includes('提交申请'))?.click();
});
await page.waitForFunction(() => Boolean(document.querySelector('.ant-form-item-explain-error')), undefined, { timeout: 5000 });
const platform = await page.evaluate(() => ({
  applyValue: document.getElementById('apply_type')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  applicantUnitTag: document.querySelector('#applicant_unit_name')?.tagName ?? '',
  applicantUnitValue: document.querySelector('#applicant_unit_name')?.value ?? '',
  applicantUnitRole: document.querySelector('#applicant_unit_name')?.getAttribute('role') ?? '',
  salesmanVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '业务员（平台账号）'),
  tenParkVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '是否达到10个车场'),
  confirmedOpenVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '是否确认开通'),
  departmentVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '部门'),
  followUpVisible: [...document.querySelectorAll('.ant-form-item-label label')].some(node => node.textContent?.trim() === '日常跟进人员'),
  tenParkValue: document.getElementById('meets_ten_parks')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  confirmedOpenValue: document.getElementById('confirmed_open')?.closest('.ant-select')?.querySelector('.ant-select-content')?.getAttribute('title') ?? '',
  errors: [...document.querySelectorAll('.ant-form-item-explain-error')].map(node => node.textContent?.trim() ?? ''),
  submits: window.__licenseSubmits ?? 0,
  submitRequests: (window.__licenseRequests ?? []).filter(url => url.includes('/submit')),
}));

assert.equal(regular.submits, 0);
assert.deepEqual(regular.submitRequests, []);
assert.equal(regular.fullWidthApplyReasonPresent, true);
assert.equal(regular.distinctAdjustReasonPresent, true);
assert.equal(regular.departmentVisible, true);
assert.equal(regular.followUpVisible, true);
assert.equal(regular.platformFieldsVisible, false);
assert.notEqual(regular.errors.length, 0);

assert.equal(platform.submits, 0);
assert.deepEqual(platform.submitRequests, []);
assert.equal(platform.salesmanVisible, true);
assert.equal(platform.tenParkVisible, true);
assert.equal(platform.confirmedOpenVisible, true);
assert.equal(platform.departmentVisible, false);
assert.equal(platform.followUpVisible, false);
assert.equal(platform.applicantUnitTag, 'INPUT');
assert.equal(platform.applicantUnitValue, '按生产审批填写单位');
assert.notEqual(platform.errors.length, 0);

const evidence = {
  generatedAt: new Date().toISOString(),
  method: 'isolated Vite app via ego-browser page.evaluate; native DOM events and React/Antd form internals only; no mouse, focus, keyboard, production write, publish, push, or Feishu instance creation',
  url: await page.url(),
  externalApprovalEvidence: {
    path: 'C:/Users/AZP-G0568/.codex/worktrees/ais-construction-exec-spec/aiservice-src/.scratch/data-flow-closure/results/approval-config-readonly.json',
    capturedAt: source.at,
    regular: { httpStatus: regularDefinition.httpStatus, code: regularDefinition.code, status: regularDefinition.definitionStatus },
    platform: { httpStatus: platformDefinition.httpStatus, code: platformDefinition.code, status: platformDefinition.definitionStatus },
  },
  initial,
  applyOptions,
  optionAssertions: {
    regularUnit: unitOptions,
    regularApplyReason: applyReasonOptions,
    regularAdjustReason: adjustReasonOptions,
    platformTenPark: platformTenOptions,
  },
  regular,
  platform,
};
await writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-source-fields/aiservice-src/.scratch/license-source-fields/dom-validation.json', JSON.stringify(evidence, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ regular, platform, optionCounts: { applyOptions: applyOptions.length, unitOptions: unitOptions.length, applyReasonOptions: applyReasonOptions.length, adjustReasonOptions: adjustReasonOptions.length, platformTenOptions: platformTenOptions.length } }, null, 2));
