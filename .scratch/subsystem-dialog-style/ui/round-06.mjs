import fs from 'node:fs/promises';
const task=await useTaskSpace('创建子系统界面样式-20261217'),page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-dialog-style/aiservice-src/.scratch/subsystem-dialog-style/online-baseline.json',JSON.stringify(await page.evaluate(()=>({url:location.href,loginRequired:document.body.textContent.includes('登录'),synced:false,text:document.body.textContent.slice(0,400)})),null,2));
