const task=await createTaskSpace('ais-license-repair-production-20261216');
const page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/licenses');
console.log(await page.snapshot());
