import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('task-node-live-20261216');
const page = await task.newPage();
const results = [];
async function check(label, expected) {
  const actual = await page.evaluate(label => {
    const node = [...document.querySelectorAll('nav button')].find(item => [...item.querySelectorAll('span')].some(span => span.textContent === label));
    return node?.textContent.includes('已完成');
  }, label);
  assert.equal(actual, expected, label);
  results.push(label + (expected ? '已完成' : '未完成'));
}
async function click(text) {
  await page.evaluate(text => [...document.querySelectorAll('button')].find(button => button.textContent.includes(text))?.click(), text);
}
async function upload(label, count = 1) {
  for (let index = 0; index < count; index++) {
  const before = await page.evaluate(label => Number(document.querySelector('input[type=file][aria-label="' + label + '"]').closest('section').textContent.match(/已上传\s*(\d+)/)?.[1] ?? 0), label);
  await page.evaluate(({label, index}) => {
    const input = document.querySelector('input[type=file][aria-label="' + label + '"]');
    if (!input) throw Error('未找到上传字段 ' + label);
    const transfer = new DataTransfer();
    transfer.items.add(new File(['隔离附件'], 'fixture-' + index + '.jpg', { type: 'image/jpeg' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, {label,index});
  await page.waitForFunction(({label,before}) => Number(document.querySelector('input[type=file][aria-label="' + label + '"]').closest('section').textContent.match(/已上传\s*(\d+)/)?.[1] ?? 0) > before, {label,before});
  }
}
await page.goto('http://127.0.0.1:5317?scene=construction');
await page.waitForSelector('nav button');
await check('施工前影像', false);
await upload('施工前现场现状图', 2);
await page.waitForFunction(() => document.querySelector('nav button[aria-label*="施工前影像"]')?.textContent.includes('已完成'));
await check('施工前影像', true);
await check('施工过程影像', false);
await click('移除');
await click('移除');
await page.waitForFunction(() => document.querySelector('nav button[aria-label*="施工前影像"]')?.textContent.includes('未完成'));
await check('施工前影像', false);
await click('施工过程影像');
await upload('清单过程照');
await page.waitForFunction(() => document.querySelector('nav button[aria-label*="施工过程影像"]')?.textContent.includes('已完成'));
await check('施工过程影像', true);
await click('完工影像');
for (const [label,count] of [['现场全景照',1],['设备正面照',4],['设备左右45°照',4],['完工线路走向图',1],['施工检查清单',1]]) await upload(label,count);
await page.waitForFunction(() => document.querySelector('nav button[aria-label*="完工影像"]')?.textContent.includes('已完成'));
await check('完工影像', true);
await check('验收', false);
await click('暂存');
await page.waitForFunction(() => window.posts.some(post => post.action === 'save'));
await page.reload();
await page.waitForSelector('nav button');
await check('施工过程影像', true);
await check('完工影像', true);
await page.goto('http://127.0.0.1:5317?scene=construction&readonly');
await page.waitForSelector('nav button');
await check('完工影像', true);

await page.goto('http://127.0.0.1:5317?scene=debugging');
await page.waitForSelector('nav button');
await click('现场核查');
await check('现场核查', false);
await page.evaluate(() => {
  for (const input of document.querySelectorAll('select')) {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(input, [...input.options].some(item => item.value === '一致') ? '一致' : '合格');
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
});
await page.waitForFunction(() => [...document.querySelectorAll('nav button')].some(button => button.textContent.includes('现场核查已完成')));
await check('现场核查', true);
await click('客户培训');
await check('客户培训', false);
await page.evaluate(() => {
  const inputs = [...document.querySelectorAll('input[type=datetime-local]')];
  inputs.forEach((input,index) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input, index ? '2026-12-16T10:00' : '2026-12-16T09:00');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
});
await upload('客户签字培训记录');
await page.waitForFunction(() => [...document.querySelectorAll('nav button')].some(button => button.textContent.includes('客户培训已完成')));
await check('客户培训', true);
await click('移除');
await page.waitForFunction(() => [...document.querySelectorAll('nav button')].some(button => button.textContent.includes('客户培训未完成')));
await check('客户培训', false);
await check('客户评价', false);
assert.ok(await page.evaluate(() => !window.posts.some(post => ['submit','receipt','task'].includes(post.action))));
await fs.writeFile(import.meta.dirname + '/dom-results.json',JSON.stringify({ scope:'真实React组件，隔离存储和API',results },null,2));
console.log(JSON.stringify(results));
