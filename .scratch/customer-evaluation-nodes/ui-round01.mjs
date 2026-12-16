const task=await createTaskSpace('customer-evaluation-dom');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5379?scene=construction&requirement=none&debug');
console.log(await page.snapshot());
