const assert=(await import('node:assert/strict')).default;
const task=await createTaskSpace('task-node-status-20261216');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:375,height:812,deviceScaleFactor:1,mobile:true});
await page.goto('http://127.0.0.1:5198/?scene=construction');
await page.waitForFunction(()=>!!document.querySelector('nav button'),undefined,{timeout:10000});
console.log(await page.snapshot());
console.log(await page.evaluate(()=>[...document.querySelectorAll('nav button')].map(b=>({text:b.innerText,width:b.offsetWidth,height:b.offsetHeight}))));
