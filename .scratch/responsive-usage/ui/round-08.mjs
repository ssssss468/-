const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
const seed=await(await fetch('http://127.0.0.1:18242/qa/reset',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({longTitle:true})})).json();
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('http://127.0.0.1:18242'+seed.url);
await page.waitForFunction(()=>!!document.querySelector('button[aria-label="新的外部调试服务商"]'));
console.log(await page.snapshot({scope:'full_page'}));
console.log({seed:seed.url,options:seed.external,file:seed.files[1]});
