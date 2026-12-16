const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
await page.reload();
await page.evaluate(() => document.querySelector('[aria-label="选择关联档案"]').click());
await page.waitForFunction(() => document.querySelector('.picker-option'));
console.log(await page.snapshot());
