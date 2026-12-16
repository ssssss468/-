import fs from 'node:fs/promises';
const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
const state=await page.evaluate(()=>({url:location.href,text:document.body.innerText}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-debug-draft-without-subsystems/aiservice-src/.scratch/debug-draft-without-subsystems/online-sync.json',JSON.stringify({at:new Date().toISOString(),...state,synced:false},null,2));
