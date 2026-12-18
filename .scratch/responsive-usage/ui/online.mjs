import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
await page.waitForFunction(()=>document.body.textContent.includes('登录')||!!document.querySelector('[contenteditable="true"]'));
const result=await page.evaluate(()=>({url:location.href,loginRequired:location.pathname.includes('/login')||document.body.textContent.includes('扫码登录'),editorAvailable:!!document.querySelector('[contenteditable="true"]')}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/online-sync.json',JSON.stringify({at:new Date().toISOString(),...result,synced:false},null,2));
console.log(result);
