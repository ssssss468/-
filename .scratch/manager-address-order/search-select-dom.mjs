import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const task = await createTaskSpace('assist-search-select-20261216-final');
const page = task.page('p1');
const base = 'http://127.0.0.1:5308';
const results = [];
const check = (condition, label) => { assert.ok(condition, label); results.push(label); };

await page.goto(base + '/assignment/test/request-1');
await page.waitForFunction(() => document.body.textContent.includes('确认回填并通知协助人员'));
check(await page.evaluate(() => !document.querySelector('select')), '原生下拉已替换');
await page.evaluate(() => document.querySelector('button[aria-label="协助调试服务商"]')?.click());
await page.waitForSelector('[data-slot="popover-content"]');
check(await page.evaluate(() => document.body.textContent.includes('主调试人员') && document.body.textContent.includes('协助调试人员')), '打开显示全量选项');
await page.fill('input[aria-label="搜索协助调试服务商"]', '协助');
await page.waitForFunction(() => {
  const items = [...document.querySelectorAll('[data-slot="command-item"]')];
  return items.length === 1 && items[0].textContent?.includes('协助调试人员');
});
check(true, '输入姓名过滤选项');
await page.evaluate(() => [...document.querySelectorAll('[data-slot="command-item"]')].find(item => item.textContent?.includes('协助调试人员'))?.click());
await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(button => button.textContent === '确认回填并通知协助人员')?.disabled);
check(await page.evaluate(() => document.querySelector('button[aria-label="协助调试服务商"]')?.textContent?.includes('协助调试人员')), '选中后回显并允许提交');
check(await page.evaluate(() => !document.querySelector('[data-slot="popover-content"]')), '选中后关闭弹层');

await page.goto(base + '/panel');
await page.waitForFunction(() => document.body.textContent.includes('调试服务商派单'));
await page.evaluate(() => document.querySelector('button[aria-label="协助调试服务商"]')?.click());
await page.waitForSelector('[data-slot="popover-content"]');
check(await page.evaluate(() => document.querySelectorAll('[data-slot="command-item"]').length === 2), '共用面板显示全量选项');
await page.fill('input[aria-label="搜索协助调试服务商"]', '主');
await page.waitForFunction(() => {
  const items = [...document.querySelectorAll('[data-slot="command-item"]')];
  return items.length === 1 && items[0].textContent?.includes('主调试人员');
});
check(true, '共用面板输入过滤');
await page.evaluate(() => [...document.querySelectorAll('[data-slot="command-item"]')].find(item => item.textContent?.includes('主调试人员'))?.click());
await page.waitForFunction(() => !document.querySelector('[data-slot="popover-content"]'));
check(await page.evaluate(() => document.querySelector('button[aria-label="协助调试服务商"]')?.textContent?.includes('主调试人员')), '共用面板选中回显');

await fs.writeFile(import.meta.dirname + '/search-select-results.json', JSON.stringify({ scope: '隔离真实React组件', checks: results.length, results }, null, 2), 'utf8');
console.log(JSON.stringify({ checks: results.length, results }));
