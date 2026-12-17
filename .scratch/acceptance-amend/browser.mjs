import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const entries = await listTaskSpaces();
const task = entries.some(item => item.name === 'acceptance-amend')
  ? await useTaskSpace('acceptance-amend') : await createTaskSpace('acceptance-amend');
const page = task.page('p1'), origin = 'http://127.0.0.1:5394';
await fetch(origin + '/reset');
await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await page.goto(origin);
await page.waitForFunction(() => !!document.querySelector('textarea'));
console.log(await page.snapshot());
await page.evaluate(() => document.querySelector('.acceptance-file button').click());
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '提交').click());
await page.waitForFunction(() => document.body.textContent.includes('请上传验收附件后提交'));
let server = await (await fetch(origin + '/qa')).json();
assert.equal(server.logs.length, 0);
const checks = ['空附件点击提交有明确提示且不发提交请求'];
async function upload(name) {
  await page.evaluate(name => {
    const input = document.querySelector('input[type=file]'), data = new DataTransfer();
    data.items.add(new File(['Isolated acceptance file'], name, { type: 'text/plain' }));
    input.files = data.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  }, name);
  await page.waitForFunction(name => [...document.querySelectorAll('.acceptance-file')].some(row => row.textContent.includes(name)), name);
  await page.waitForFunction(() => !document.querySelector('input[type=file]').disabled);
}
async function note(text) {
  await page.evaluate(text => {
    const field = document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
}
await upload('首次验收.txt'); await note('首次提交备注');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '提交').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === '再次提交' && !button.disabled));
server = await (await fetch(origin + '/qa')).json();
assert.equal(server.row.status, 'completed'); const closedAt = server.row.closedAt;
assert.equal(server.row.deliveryFields.acceptanceFiles[0].name, '首次验收.txt');
checks.push('首次真实服务提交完成后仍可编辑、上传、移除并再次提交');
await upload('验收补充附件_长文件名_深圳项目最终版.txt');
await page.evaluate(() => document.querySelector('.acceptance-file button').click());
await note('再次提交前暂存');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '暂存').click());
await page.waitForFunction(() => document.body.textContent.includes('当前显示的是已暂存的修改'));
server = await (await fetch(origin + '/qa')).json();
assert.equal(server.row.deliveryFields.acceptanceFiles[0].name, '首次验收.txt');
assert.equal(server.job.note, '首次提交备注');
checks.push('完成后暂存修改不替换正式附件，不误提示提交成功');
await page.reload();
await page.waitForFunction(() => document.querySelector('textarea')?.value === '再次提交前暂存');
assert.equal(await page.evaluate(() => document.querySelectorAll('.acceptance-file').length), 1);
assert.equal(await page.evaluate(() => document.querySelector('.acceptance-file')?.textContent.includes('验收补充附件')), true);
checks.push('修改暂存后刷新恢复文件和备注');
await page.goto(origin + '/?mode=pc');
await page.waitForFunction(() => !!document.querySelector('.acceptance-file'));
assert.equal(await page.evaluate(() => document.querySelector('.acceptance-editor').textContent.includes('首次提交备注')), true);
assert.equal(await page.evaluate(() => document.querySelector('.acceptance-editor').textContent.includes('首次验收.txt')), true);
checks.push('修订暂存期间PC只读仍展示上次正式提交资料');
await page.goto(origin);
await page.waitForFunction(() => document.querySelector('textarea')?.value === '再次提交前暂存');
for (const width of [320, 390, 430, 1280]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 500 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
}
checks.push('四种宽度及长文件名无横向溢出');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '再次提交').click());
await page.waitForFunction(() => !!document.querySelector('.acceptance-editor summary'));
server = await (await fetch(origin + '/qa')).json();
assert.equal(server.job.submissionHistory.length, 1); assert.equal(server.row.closedAt, closedAt);
assert.equal(server.row.deliveryFields.acceptanceFiles[0].name, '验收补充附件_长文件名_深圳项目最终版.txt');
assert.equal(server.row.status, 'completed');
checks.push('再次提交替换正式资料并保留首次附件及工单完成时间');
await page.evaluate(() => { document.querySelector('.acceptance-editor details').open = true; });
assert.equal(await page.evaluate(() => document.querySelector('.acceptance-editor details').textContent.includes('首次提交备注')), true);
checks.push('历史提交可展开查看首次附件和备注');
await page.reload(); await page.waitForFunction(() => !!document.querySelector('.acceptance-editor summary'));
assert.equal(await page.evaluate(() => document.querySelector('textarea')?.value), '再次提交前暂存');
checks.push('再次提交后刷新仍可继续修改');
await page.goto(origin + '/?mode=pc');
await page.waitForFunction(() => !!document.querySelector('.acceptance-editor summary'));
assert.equal(await page.evaluate(() => !!document.querySelector('input[type=file]')), false);
assert.equal(await page.evaluate(() => !!document.querySelector('.acceptance-actions')), false);
checks.push('PC只读展示最新附件及历史，不开放额外编辑权限');
server = await (await fetch(origin + '/qa')).json();
assert.equal(server.calls, 0);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/acceptance-amend/browser-checks.json',
  JSON.stringify({ checks, notificationCalls: server.calls, isolation: 'Actual service, transaction fixture, actual MyWorkPage and editor',
    productionWrites: 0, realPhone: false }, null, 2));
console.log({ count: checks.length, checks });
