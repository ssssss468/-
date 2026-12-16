import fs from 'node:fs/promises';
const task = await useTaskSpace('grid-association-on-create-20261216');
const page = task.page('p1');
const results = [];
const check = async (name, predicate) => {
  const result = await page.evaluate(predicate);
  if (!result) throw new Error(name);
  results.push({ name, pass: result });
};
await check('地址位于关联操作前', () => {
  const text = document.querySelector('main').innerText;
  return text.indexOf('上海市杨浦区测试路88号') < text.indexOf('关联项目和子系统');
});
await check('唯一匹配默认选中且尚未保存', () => document.querySelector('button[aria-label="项目档案项目名称"]').innerText.includes('本网格地址唯一项目'));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText === '确认关联并回填工单').click());
await page.waitForFunction(() => document.body.innerText.includes('已关联项目') && !!document.querySelector('[aria-label="子系统关联"]'));
await check('项目保存后显示早期子系统准备', () => document.body.innerText.includes('开始调试仍须满足施工及审批'));
await page.waitForFunction(() => !!document.querySelector('[role="checkbox"][aria-label="选择正式出入口子系统"]'));
await page.evaluate(() => document.querySelector('[role="checkbox"][aria-label="选择正式出入口子系统"]').click());
console.log(await page.snapshot({ scope: 'full_page' }));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/qa/ui-flow.json', JSON.stringify(results, null, 2));
