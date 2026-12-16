const task=await useTaskSpace('assist-two-stage-20261216');
const page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='选择').click());
await page.waitForFunction(()=>document.body.textContent.includes('模拟施工管理系统触发')&&document.body.textContent.includes('调试服务商'));
console.log(await page.snapshot());
