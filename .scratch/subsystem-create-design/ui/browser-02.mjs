const task = await useTaskSpace('subsystem-create-development-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].find(node => node.textContent === '创建子系统').click());
await page.waitForFunction(() => !!document.querySelector('[role="dialog"]') && document.body.innerText.includes('所属项目'));
console.log(await page.snapshot({scope:'full_page'}));
