const task = await createTaskSpace('subsystem-create-development-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5296');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(node => node.textContent === '创建子系统'));
console.log(await page.snapshot({scope:'full_page'}));
