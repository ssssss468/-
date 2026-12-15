const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.reload();
await page.waitForFunction(() => window.testState?.requests.length > 0, undefined, { timeout: 12000 });
await page.evaluate(() => document.querySelector('button[aria-label="销售合同"]').click());
console.log(await page.snapshot({ scope: 'full_page' }));
