const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
const checks = [];
const assert = (value, name) => { if (!value) throw Error(name); checks.push(name); };
await page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].at(-1).querySelectorAll('button')[2].click());
await page.waitForFunction(() => document.querySelectorAll('[role=dialog]').length === 1, undefined, { timeout: 3000 });
assert(await page.evaluate(() => document.querySelector('input[aria-label="服务地址"]').value === ''), 'map cancel preserves blank address');
await page.evaluate(() => {
  window.testState.geocodeDelay = true;
  const input = document.querySelector('input[aria-label="服务地址"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '旧地址请求');
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForFunction(() => window.testState.pendingGeocodes.length === 1, undefined, { timeout: 4000 });
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '地图选址').click());
await page.waitForFunction(() => document.querySelector('input[aria-label="搜索位置"]'), undefined, { timeout: 3000 });
await page.evaluate(() => {
  const input = document.querySelector('input[aria-label="搜索位置"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '伦教街道办事处');
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '搜索').click());
await page.waitForFunction(() => document.querySelector('ul[aria-label="地址搜索结果"] button'), undefined, { timeout: 3000 });
await page.evaluate(() => document.querySelector('ul[aria-label="地址搜索结果"] button').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === '使用该位置' && !b.disabled), undefined, { timeout: 3000 });
assert(await page.evaluate(() => document.querySelector('input[aria-label="服务地址"]').value === '旧地址请求'), 'candidate selection does not modify form');
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '使用该位置').click());
await page.waitForFunction(() => document.body.textContent.includes('地图新负责人'), undefined, { timeout: 3000 });
assert(await page.evaluate(() => document.querySelector('input[aria-label="服务地址"]').value.includes('顺德区')), 'map confirm fills normalized address');
await page.evaluate(() => { window.testState.pendingGeocodes.shift()(); });
assert(await page.evaluate(() => document.querySelector('input[aria-label="服务地址"]').value.includes('顺德区') && document.body.textContent.includes('地图新负责人')), 'late geocode cannot overwrite map choice or manager');
await page.evaluate(() => {
  for (const [name, value] of [['values.parkingContact', '地图测试联系人'], ['values.parkingContactPhone', '13800000000'], ['values.operatorInfo', '运营方保持']]) {
    const input = document.querySelector(`input[name="${name}"]`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
await page.evaluate(() => document.querySelector('form').requestSubmit());
await page.waitForFunction(() => window.testState.submissions.length === 1, undefined, { timeout: 5000 });
const body = await page.evaluate(() => window.testState.submissions[0]);
assert(body.addressSource === 'map', 'create submits top-level map source');
assert(!('addressSource' in body.values), 'source excluded from persisted values');
assert(body.values.district === '顺德区' && body.values.town === '伦教街道', 'create submits final administrative area');
assert(body.values.longitude === 113.220148 && body.values.latitude === 22.867626, 'create preserves selected coordinates');
assert(body.values.operatorInfo === '运营方保持', 'unrelated operator field preserved');
console.log({ passed: checks.length, checks });
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-spec/aiservice-src/.scratch/service-address-map-picker/integration-create-results.json', JSON.stringify({ passed: checks.length, checks }, null, 2));
