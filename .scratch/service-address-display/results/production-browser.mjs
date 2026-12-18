import fs from 'node:fs/promises';
const task=await useTaskSpace('service-address-display');
const page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/0e25751b-0f74-4dee-ab37-b9ce727b37b9');
await page.waitForFunction(()=>document.body.innerText.includes('服务信息')||document.body.innerText.includes('登录'));
console.log(await page.snapshot({scope:'full_page'}));
