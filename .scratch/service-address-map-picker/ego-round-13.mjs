const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(b => b.textContent.trim() === '搜索')?.disabled, undefined, { timeout: 25000 });
await page.evaluate(() => {
  const canvas = document.querySelector('.amap-container');
  if (canvas) { canvas.style.minHeight = '300px'; canvas.style.height = '300px'; }
  const input = document.querySelector('input[aria-label="搜索位置"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '佛山市顺德区伦教街道办事处');
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '搜索').click());
await page.waitForFunction(() => document.querySelector('ul[aria-label="地址搜索结果"] button'), undefined, { timeout: 20000 });
await page.evaluate(() => document.querySelector('ul[aria-label="地址搜索结果"] button').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.trim() === '使用该位置' && !b.disabled), undefined, { timeout: 20000 });
const result = await page.evaluate(() => ({
  sdk: !!window.AMap?.Map, mapContainer: !!document.querySelector('.amap-container'),
  searchResults: document.querySelectorAll('ul[aria-label="地址搜索结果"] button').length,
  preview: document.querySelector('[role=dialog]')?.textContent,
  businessWrites: window.testState.submissions.length,
}));
if (!result.sdk || !result.mapContainer || !result.preview.includes('顺德区') || result.businessWrites !== 0) throw Error('Real map integration failed');
console.log({ sdk: result.sdk, mapContainer: result.mapContainer, searchResults: result.searchResults,
  district: '顺德区', businessWrites: result.businessWrites });
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-spec/aiservice-src/.scratch/service-address-map-picker/integration-real-map-results.json', JSON.stringify(result, null, 2));
await page.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '使用该位置').click());
