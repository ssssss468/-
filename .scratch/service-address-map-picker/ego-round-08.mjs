const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.evaluate(() => {
  document.querySelector('button[aria-label="销售合同"]').click();
  [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '地图选址').click();
});
await page.waitForFunction(() => !!window.fixtureMap, undefined, { timeout: 5000 });
console.log(await page.snapshot({ scope: 'full_page' }));
