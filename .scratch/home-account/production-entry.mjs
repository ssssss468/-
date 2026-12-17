import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-home-account/aiservice-src/.scratch/home-account';
const task=await useTaskSpace('首页账号登录退出-20261217'),page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.cdp('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 Feishu/7.0'});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/start');
console.log(await page.snapshot({scope:'full_page'}));
