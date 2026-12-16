const task = await useTaskSpace('subsystem-create-development-20261216');
const page = task.page('p1');
console.log(await page.evaluate(() => [...document.querySelector('[role="dialog"]').querySelectorAll('select')].map(node => ({
  value:node.value, html:node.outerHTML.slice(0,900)
}))));
await page.evaluate(() => document.querySelector('[role="dialog"] button[aria-label="所属项目"]').click());
console.log(await page.snapshot({scope:'full_page'}));
