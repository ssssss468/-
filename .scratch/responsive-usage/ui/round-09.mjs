const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>document.querySelector('button[aria-label="新的外部调试服务商"]').click());
console.log(await page.snapshot({scope:'full_page'}));
