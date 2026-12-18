import fs from 'node:fs/promises';
const task=await useTaskSpace('construction cross day save'),page=task.page('p1');
const result=await page.evaluate(()=>({loginRequired:document.body.innerText.includes('微信扫码登录'),synced:false}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-construction-cross-day/aiservice-src/.scratch/construction-cross-day-save/online-sync.json',JSON.stringify({at:new Date().toISOString(),...result},null,2));
console.log(JSON.stringify(result));
