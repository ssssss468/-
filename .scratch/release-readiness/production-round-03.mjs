const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/start');
console.log(await page.snapshot());
