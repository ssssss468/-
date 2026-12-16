const task = await useTaskSpace('hide-delivery-coordinates-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5239/pc');
console.log(await page.snapshot({ scope: 'full_page' }));
await page.evaluate(() => document.querySelector('button[aria-label="销售合同"]').click());
await page.waitForFunction(() => document.body.innerText.includes('隔离合同'));
console.log(await page.snapshot({ scope: 'full_page' }));
