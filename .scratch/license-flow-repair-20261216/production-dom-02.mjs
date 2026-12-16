const task=await useTaskSpace('ais-license-repair-production-20261216');
const page=task.page('p1');
await page.waitForFunction(()=>!document.body.innerText.includes('正在读取接入配置'),undefined,{timeout:15000});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='创建软件授权申请').click());
console.log(await page.snapshot());
