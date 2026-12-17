const spaces=await listTaskSpaces();console.log(spaces.map(x=>({name:x.name,ownership:x.ownership})));
const prior=spaces.find(x=>x.name==='employee-mobile-link-auth');const task=prior?await useTaskSpace(prior.name):await createTaskSpace('employee-mobile-link-auth');const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('http://127.0.0.1:5189/app/app_17m3k7g91jy/delivery/m/work/isolated?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.innerText.includes('登录艾服务'),undefined,{timeout:20000});console.log(await page.snapshot());
