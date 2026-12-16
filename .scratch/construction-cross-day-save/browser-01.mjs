const task=await createTaskSpace('construction cross day save');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5284');
await page.waitForFunction(()=>!!document.querySelector('nav button'));
console.log(await page.snapshot());
