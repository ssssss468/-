import fs from 'node:fs/promises';const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-rating-qr/aiservice-src/.scratch/customer-evaluation-qr/production-mobile-entry.json',JSON.stringify(await page.evaluate(()=>({url:location.href,loginRequired:!!document.querySelector('[aria-label="手机号登录"]'),hasQr:!!document.querySelector('img[alt$="客户评价二维码"]')})),null,2));
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72');
await page.waitForFunction(()=>document.body.textContent.includes('SC-202612-064'));
console.log(await page.snapshot({scope:'full_page'}));
