const task = await useTaskSpace('provider-transfer-layout-20261217');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].filter(x => x.textContent.trim() === '转派')[2].click());
await page.waitForFunction(() => !!document.querySelector('[aria-label="协助调试服务商"]'));
console.log(await page.snapshot());
await page.evaluate(() => {
  const el = document.querySelector('[aria-label="协助调试服务商"]');
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse', ctrlKey: false }));
});
console.log(await page.snapshot());
