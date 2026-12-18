const task=await createTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5287');
console.log(await page.snapshot({scope:'full_page'}));
