import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const task=await useTaskSpace('customer-evaluation-production'),page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.textContent.includes('查看调试客户评价'),undefined,{timeout:30000});
const result=await page.evaluate(()=>({shortcut:document.body.textContent.includes('查看调试客户评价'),nodes:[...document.querySelectorAll('nav.debugging-steps button')].map(b=>b.textContent.trim()),waitingConstruction:document.body.textContent.includes('待施工完成后办理')}));assert.ok(result.shortcut);assert.ok(result.nodes.some(x=>x.includes('客户评价')));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/production-debug-browser.json',JSON.stringify({...result,at:new Date().toISOString(),writes:0},null,2));console.log(result);
