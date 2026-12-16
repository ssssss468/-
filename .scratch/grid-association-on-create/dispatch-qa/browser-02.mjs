const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
console.log(await page.evaluate(() => [...document.querySelectorAll('[role],input')].map(element=>({tag:element.tagName,role:element.getAttribute('role'),text:element.textContent?.slice(0,65),placeholder:element.getAttribute('placeholder')}))));
await page.evaluate(() => [...document.querySelectorAll('[role="comboboxgrouping"]')][0].click());
console.log(await page.snapshot({scope:'full_page'}));
