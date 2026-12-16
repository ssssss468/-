const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('现场核查')).click());
console.log(await page.snapshot({scope:'full_page'}));
