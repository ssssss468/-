import fs from 'node:fs/promises';
const task=await useTaskSpace('construction cross day save'),page=task.page('p1');
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
const url=await page.url();
const result={at:new Date().toISOString(),loginRequired:url.includes('/login/'),synced:false};
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-construction-cross-day/aiservice-src/.scratch/construction-cross-day-save/online-sync.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
