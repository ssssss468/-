const task = await createTaskSpace('服务地址03通用编辑验收');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5193/?type=survey');
await page.waitForFunction(() => !!document.querySelector('#detail'));
console.log(await page.snapshot());
