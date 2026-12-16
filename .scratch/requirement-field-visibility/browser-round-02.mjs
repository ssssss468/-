const task=await useTaskSpace('requirement-field-visibility-20261216');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1365,height:900,deviceScaleFactor:1,mobile:false});
await page.goto('http://127.0.0.1:5198');
console.log(await page.snapshot());
console.log(await page.evaluate(()=>({readCount:window.reads,ready:!!window.setScenario,text:document.body.innerText.slice(0,2200)})));
