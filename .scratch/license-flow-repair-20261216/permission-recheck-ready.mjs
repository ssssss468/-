const task = await useTaskSpace('ais-license-repair-20261216');
const page = task.page('p1');
console.log(await page.evaluate(() => document.body.innerText));
