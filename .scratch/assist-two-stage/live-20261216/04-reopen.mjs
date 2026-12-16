const task=await useTaskSpace('assist-two-stage-20261216');
const page=task.page('p1');
await page.reload();
await page.waitForFunction(()=>document.body.textContent.includes('SC-202612-063')&&[...document.querySelectorAll('button')].some(b=>b.textContent==='选择'));
console.log(await page.snapshot());
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='选择').click());
await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='模拟施工管理系统触发'&&!b.disabled));
console.log(await page.snapshot());
