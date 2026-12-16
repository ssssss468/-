const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].find(element=>element.textContent.includes('隔离施工单位')).click());
await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
await page.evaluate(() => [...document.querySelectorAll('div[role="combobox"]')][1].click());
await page.waitForFunction(() => document.body.textContent.includes('隔离施工人员'));
console.log(await page.snapshot({scope:'full_page'}));
