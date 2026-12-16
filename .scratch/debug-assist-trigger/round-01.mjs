const task=await createTaskSpace('debug-assist-trigger-20261216');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5196');
console.log(await page.snapshot());
