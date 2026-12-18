const task = await createTaskSpace('调试节点本地验收');
const page = task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('http://127.0.0.1:5187/?scene=external');
console.log(await page.snapshot());
console.log(await page.evaluate(() => ({text:document.body.innerText,html:document.getElementById('root')?.innerHTML.slice(0,500),errors:window.errors})));
