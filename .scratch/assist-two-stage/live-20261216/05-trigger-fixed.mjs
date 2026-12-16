import fs from 'node:fs/promises';
const task=await useTaskSpace('assist-two-stage-20261216');
const page=task.page('p1');
await page.evaluate(()=>{
 const button=[...document.querySelectorAll('button')].find(b=>b.textContent==='模拟施工管理系统触发');
 if(!button||button.disabled)throw Error('触发按钮不可用');
 button.click();
});
await page.waitForFunction(()=>document.body.textContent.includes('派单已发送到施工组飞书群')||document.querySelector('[role=alert]')||document.body.textContent.includes('群派单发送失败'),undefined,{timeout:60000});
const result=await page.evaluate(()=>({text:[...document.querySelectorAll('[role=status],[role=alert]')].map(e=>e.textContent)}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-two-stage/aiservice-src/.scratch/assist-two-stage/live-20261216/group-ui.json',JSON.stringify({at:new Date().toISOString(),...result},null,2));
console.log(await page.snapshot());
console.log(JSON.stringify(result));
