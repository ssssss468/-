const task = await useTaskSpace('service-address-map-integration');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('nav button')].find(b => b.textContent === 'edit').click());
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent === '保存工单信息'), undefined, { timeout: 5000 });
console.log(await page.snapshot({ scope: 'full_page' }));
