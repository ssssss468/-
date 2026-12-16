import fs from 'node:fs/promises';
const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/qa';
const task = await useTaskSpace('grid-association-on-create-20261216');
const page = task.page('p1');
const click = text => page.evaluate(value => [...document.querySelectorAll('button')].find(button => button.innerText === value).click(), text);
const fill = (selector, value) => page.evaluate(({ selector, value }) => {
  const input = document.querySelector(selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, { selector, value });
await page.waitForFunction(() => Boolean(document.querySelector('[aria-label="子系统关联"] button')));
const before = await page.evaluate(() => window.qa.state());
if (before.createCount !== 1 || before.project.name !== '超时恢复项目') throw Error('上轮恢复结果未保持');
await click('新建子系统');
await page.waitForFunction(() => Boolean(document.querySelector('#grid-create-software')));
await fill('#grid-create-name', '不在搜索结果的新建子系统');
await fill('#grid-create-software', '正式软件');
await page.evaluate(() => [...document.querySelectorAll('fieldset label')].find(label => label.innerText === '出入口').querySelector('input').click());
await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(button => button.innerText === '创建并选择').disabled);
await click('创建并选择');
await page.waitForFunction(() => document.body.innerText.includes('不在搜索结果的新建子系统（已选，其他页）'));
const selected = await page.evaluate(() => ![...document.querySelectorAll('button')].find(button => button.innerText === '保存关联').disabled);
await click('保存关联');
await page.waitForFunction(() => document.body.innerText.includes('已保存关联（1）'));
const final = await page.evaluate(() => window.qa.state());
const results = [
  { name: '创建回读失败关闭重开刷新均恢复原请求', pass: before.createCount === 1 && Object.keys(before.creations).length === 1 },
  { name: '搜索结果以外新建子系统自动选中', pass: selected },
  { name: '搜索结果以外新建子系统成功保存', pass: final.selected[0].name === '不在搜索结果的新建子系统' },
];
if (results.some(result => !result.pass)) throw Error('修复回归失败');
await fs.writeFile(dir + '/ui-recovery.json', JSON.stringify(results, null, 2));
console.log(results);
