import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src/.scratch/subsystem-create-design/ui';
const task=await useTaskSpace('subsystem-create-development-20261216');const page=task.page('p1');
await page.evaluate(()=>document.querySelector('[role="dialog"] button[type="submit"]').click());await page.waitForFunction(()=>document.querySelector('[role="dialog"]').innerText.includes('子系统已创建')||!!document.querySelector('[role="dialog"] [role="alert"]'),undefined,{timeout:120000});
const result=await page.evaluate(()=>({at:new Date().toISOString(),text:document.querySelector('[role="dialog"]').innerText,request:window.__subsystemCreateRequest}));await fs.writeFile(dir+'/production-create-retry.json',JSON.stringify(result,null,2));console.log(result);
