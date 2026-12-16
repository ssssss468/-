import fs from 'node:fs/promises';
const task=await createTaskSpace('customer-evaluation-production');
const page=await task.newPage();
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log(await page.snapshot());
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/online-baseline.json',JSON.stringify({at:new Date().toISOString(),url:await page.url(),snapshot:await page.snapshot()},null,2));
