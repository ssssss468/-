const task = await createTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:18831');
console.log(await page.snapshot());
