import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const task=await useTaskSpace('customer-evaluation-production'),page=task.page('p1');
await page.reload();await page.waitForFunction(()=>[...document.querySelectorAll('nav button')].some(b=>b.textContent.includes('客户评价')),undefined,{timeout:30000});
const result=await page.evaluate(()=>({url:location.href,constructionNodes:[...document.querySelectorAll('nav[aria-label="施工服务进度"] button')].map(b=>b.textContent.trim()),reviewRetained:document.body.textContent.includes('不通过'),debugShortcut:document.body.textContent.includes('查看调试客户评价')}));assert.equal(result.constructionNodes.length,6);assert.ok(result.constructionNodes.some(s=>s.includes('客户评价')));assert.ok(result.reviewRetained);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/production-browser.json',JSON.stringify({...result,at:new Date().toISOString(),writes:0},null,2));console.log(result);
