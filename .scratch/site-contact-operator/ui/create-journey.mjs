const fs = await import('node:fs/promises');
const existing = (await listTaskSpaces()).find(space => space.name === 'site-contact-create');
const task = existing ? await useTaskSpace('site-contact-create') : await createTaskSpace('site-contact-create');
const page = task.page('p1');
const checks = [];
const assert = (ok, message) => { if (!ok) throw Error(message); checks.push(message); };
const evidence = () => page.evaluate(async () => (await fetch('/__evidence')).json());
const postCount = data => data.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length;
const setPc = async (selector, value) => page.evaluate(({ selector, value }) => {
  const input = document.querySelector(selector);
  if (!input) throw Error('missing ' + selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, { selector, value });

await page.goto('http://127.0.0.1:5239/pc');
await page.waitForFunction(() => !!document.querySelector('button[aria-label="销售合同"]'));
await page.evaluate(() => document.querySelector('button[aria-label="销售合同"]').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.includes('隔离合同')));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('隔离合同')).click());
await page.waitForFunction(async () => {
  const data = await (await fetch('/__evidence')).json();
  return document.body.innerText.includes('QA · 隔离合同') && data.requests.some(request => request.url.endsWith('/create-context'));
});
await setPc('input[aria-label="服务地址"]', '广东省佛山市禅城区祖庙街道隔离地址');
await setPc('input[name="values.parkingContact"]', '现场联系人甲');
await setPc('input[name="values.parkingContactPhone"]', '00000000000');
await page.waitForFunction(() => document.body.innerText.includes('隔离负责人'));
let pc = await page.evaluate(() => ({
  operatorInput: !!document.querySelector('input[name="values.operatorInfo"]'),
  text: document.body.innerText,
  labels: [...document.querySelectorAll('label')].map(label => label.textContent.trim()),
}));
assert(!pc.operatorInput, 'PC创建无运营方输入');
assert(pc.labels.includes('现场联系人 *') && pc.labels.includes('现场联系人联系方式 *'), 'PC创建显示两个新联系人名称');
assert(!pc.text.includes('车场联系人') && !pc.text.includes('请填写运营方/管理方'), 'PC创建无旧联系人名称和运营方必填提示');
await page.evaluate(() => document.querySelector('form').requestSubmit());
await page.waitForFunction(async () => {
  const data = await (await fetch('/__evidence')).json();
  return data.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length === 1;
});
let data = await evidence();
assert(data.document.values.operatorInfo === '', 'PC未填运营方仍创建成功且落为空');
assert(data.document.values.parkingContact === '现场联系人甲' && data.document.values.parkingContactPhone === '00000000000', 'PC联系人和电话保存正确');

await page.goto('http://127.0.0.1:5239/edit');
await page.waitForFunction(() => document.querySelector('input[name="parkingContact"]')?.value === '现场联系人甲');
let edit = await page.evaluate(() => ({
  operatorInput: !!document.querySelector('input[name="operatorInfo"]'),
  text: document.body.innerText,
}));
assert(!edit.operatorInput && edit.text.includes('待调试服务商填写'), 'PC普通编辑运营方只读并提示调试填写');
await setPc('input[name="parkingContact"]', '现场联系人乙');
await page.evaluate(() => document.querySelector('form').requestSubmit());
await page.waitForFunction(async () => {
  const data = await (await fetch('/__evidence')).json();
  return data.document.revision === 2 && data.document.values.parkingContact === '现场联系人乙';
});
data = await evidence();
assert(data.document.values.operatorInfo === '', '普通编辑保存联系人后仍保留运营方空值');
assert(data.logs.length === 1 && data.logs[0][2].includes('现场联系人'), '普通编辑日志使用新联系人名称');

await page.goto('http://127.0.0.1:5239/detail');
await page.waitForFunction(() => document.body.innerText.includes('现场联系人乙'));
const detail = await page.evaluate(() => ({text:document.body.innerText,operatorInput:!!document.querySelector('input[name="operatorInfo"]')}));
assert(detail.text.includes('现场联系人联系方式') && detail.text.includes('现场联系人乙'), 'PC详情回显新联系人和电话');
assert(detail.text.includes('运营方/管理方') && !detail.operatorInput, 'PC详情运营方只读且无旧必填阻断');
assert(!detail.text.includes('车场联系人'), 'PC详情无旧联系人名称');

await page.goto('http://127.0.0.1:5239/work');
await page.waitForFunction(() => document.body.innerText.includes('现场联系人乙'));
const work = await page.evaluate(() => document.body.innerText);
assert(work.includes('现场联系人') && work.includes('现场联系人联系方式') && !work.includes('车场联系人'), '手机工单详情统一新名称');

await page.goto('http://127.0.0.1:5239/provider');
await page.waitForFunction(() => document.body.innerText.includes('现场联系人乙'));
const provider = await page.evaluate(() => document.body.innerText);
assert(provider.includes('现场联系人联系方式') && !provider.includes('车场联系人'), '服务商查看工单统一新名称');

await page.goto('http://127.0.0.1:5239/mobile');
await page.waitForFunction(() => !!document.querySelector('#mobile')?.contentDocument?.querySelector('#cardCreate'));
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#cardCreate').click());
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#fContract').click());
await page.waitForFunction(() => document.querySelector('#mobile').contentDocument.querySelector('#sheetList').innerText.includes('隔离合同'));
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#sheetList .opt').click());
await page.evaluate(() => {
  const frame = document.querySelector('#mobile');
  for (const [id, value] of [['fAddress', '广东省佛山市禅城区祖庙街道隔离地址'], ['fContact', '手机现场联系人'], ['fContactPhone', '00000000000']]) {
    const input = frame.contentDocument.getElementById(id);
    input.value = value;
    input.dispatchEvent(new frame.contentWindow.Event('input', { bubbles: true }));
  }
});
await page.waitForFunction(() => document.querySelector('#mobile').contentDocument.querySelector('#fManager').innerText.includes('隔离负责人'));
const mobile = await page.evaluate(() => {
  const frameDocument = document.querySelector('#mobile').contentDocument;
  return { operatorInput: !!frameDocument.querySelector('#fOperator'), text: frameDocument.body.innerText,
    labels: [...frameDocument.querySelectorAll('.lab')].map(label => label.textContent.trim()) };
});
assert(!mobile.operatorInput, 'H5创建无运营方输入');
assert(mobile.labels.some(label => label.includes('现场联系人')) && mobile.labels.some(label => label.includes('现场联系人联系方式')), 'H5创建显示新联系人名称');
assert(!mobile.text.includes('车场联系人'), 'H5创建无旧联系人名称');
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#btnSubmit').click());
await page.waitForFunction(async () => {
  const data = await (await fetch('/__evidence')).json();
  return data.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length === 2;
});
data = await evidence();
assert(data.document.values.operatorInfo === '' && data.document.values.parkingContact === '手机现场联系人', 'H5未填运营方仍创建成功并保存联系人');
assert(await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#successOverlay').classList.contains('show')), 'H5显示创建成功');
assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '桌面页面无整页横向溢出');
assert(data.requests.every(request => request.status === 200), '隔离创建及读取请求全部成功');

const result = { at: new Date().toISOString(), boundary: '实际PC创建/编辑/详情、服务商查看、H5创建与详情，真实服务schema和隔离HTTP持久化，无生产写入', checks,
  final: { revision: data.document.revision, values: data.document.values, requests: data.requests, logs: data.logs } };
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator/ui/create-browser-results.json', JSON.stringify(result, null, 2));
console.log({checks,revision:data.document.revision,requests:data.requests.length,logs:data.logs});
await task.finish({ keep: [] });
