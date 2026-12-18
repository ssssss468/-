const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/delivery');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b=>b.innerText.includes('新建工单')));
await page.evaluate(() => [...document.querySelectorAll('button')].find(b=>b.innerText.includes('新建工单')).click());
await page.waitForFunction(() => !!document.querySelector('[role="dialog"]'));
console.log((await page.snapshot({scope:'full_page'})).slice(-15000));
