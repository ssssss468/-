const task = await createTaskSpace('provider-transfer-layout-20261217');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5296');
console.log(await page.snapshot());
