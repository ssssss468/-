import fs from 'node:fs/promises';
const task=await useTaskSpace('创建子系统界面样式-20261217'),page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/subsystems');
console.log(await page.snapshot({scope:'full_page'}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-dialog-style/aiservice-src/.scratch/subsystem-dialog-style/production-entry.json',JSON.stringify(await page.evaluate(()=>({url:location.href,text:document.body.textContent.slice(0,3000),hasProjectSelect:!!document.querySelector('#subsystem-project')})),null,2));
