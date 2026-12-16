const task = await createTaskSpace('grid-association-independent-review-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5398');
await page.waitForFunction(()=>document.body.textContent.includes('待保存选择'));
console.log(await page.snapshot({scope:'full_page'}));
