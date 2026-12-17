const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
console.log(await page.evaluate(()=>[...document.querySelectorAll('[role="combobox"]')].map(n=>n.outerHTML.slice(0,1800))));
console.log(await page.snapshot({scope:'full_page'}));
