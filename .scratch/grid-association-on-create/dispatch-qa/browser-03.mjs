const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('div[role="combobox"]').click());
await page.waitForFunction(() => document.body.textContent.includes('隔离施工单位'));
console.log(await page.snapshot({scope:'full_page'}));
