const task=await useTaskSpace('employee-mobile-link-auth');const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy/delivery/m/start');
await page.waitForFunction(()=>!document.body.innerText.includes('正在确认登录状态'),undefined,{timeout:30000});
console.log(await page.evaluate(()=>({url:location.href,title:document.title,text:document.body.innerText,width:innerWidth,scroll:document.documentElement.scrollWidth,platform:!!window.__platform__?.employeePortal,scripts:[...document.scripts].map(x=>x.src).filter(x=>x.includes('employee-ui'))})));
console.log(await page.snapshot());
