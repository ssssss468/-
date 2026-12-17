const task=await createTaskSpace('创建子系统界面样式-20261217');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await page.goto('http://127.0.0.1:5298');
await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(n=>n.textContent==='创建子系统'));
console.log(await page.snapshot({scope:'full_page'}));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]')&&!document.body.textContent.includes('正在读取项目'));
console.log(await page.snapshot({scope:'full_page'}));
