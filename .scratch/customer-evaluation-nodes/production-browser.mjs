import fs from 'node:fs/promises';
const task=await useTaskSpace('customer-evaluation-production');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/online-baseline.json',JSON.stringify({at:new Date().toISOString(),url:await task.page('p2').url(),snapshot:await task.page('p2').snapshot(),synced:false},null,2));
await task.page('p1').goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=construction&task=construction');
console.log(await task.page('p1').snapshot());
