const task=await useTaskSpace('ais-license-department-permission-20261216');const page=task.page('p1');
console.log(await page.evaluate(()=>({text:document.body.innerText.slice(0,10000),buttons:[...document.querySelectorAll('button')].filter(x=>x.textContent==='开通权限').map(x=>({disabled:x.disabled}))})));
await page.goto('https://open.feishu.cn/app/cli_a576adb79db8500b/version');console.log(await page.snapshot());
