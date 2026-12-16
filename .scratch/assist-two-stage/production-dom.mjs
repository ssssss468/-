import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task=await createTaskSpace('assist-two-stage-20261216');
const page=task.page('p1');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const readback=JSON.parse(await fs.readFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-two-stage/aiservice-src/.scratch/assist-two-stage/production-readback.json','utf8'));
await page.goto(base+'/delivery/m/work/'+readback.ticketId+'?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.textContent.includes('调试执行情况')||document.body.textContent.includes('读取失败')||document.body.textContent.includes('登录'));
console.log(await page.snapshot());
const work=await page.evaluate(()=>({url:location.href,hasExecution:document.body.textContent.includes('调试执行情况'),hasManagement:/调试服务商派单|提交协助调试服务商|补发调试通知|调试转派/.test(document.body.textContent)}));
if(work.hasExecution)assert.equal(work.hasManagement,false);
await page.goto(base+'/delivery/debugging-assist');
await page.waitForFunction(()=>document.body.textContent.includes('协助调试派单触发')||document.body.textContent.includes('登录'));
console.log(await page.snapshot());
const trigger=await page.evaluate(()=>({url:location.href,hasTrigger:document.body.textContent.includes('协助调试派单触发'),hasExplanation:document.body.textContent.includes('先发群派单'),hasStaffSelect:!!document.querySelector('select[aria-label="协助调试服务商"]')}));
if(trigger.hasTrigger){assert(trigger.hasExplanation);assert.equal(trigger.hasStaffSelect,false);}
const result={at:new Date().toISOString(),work,trigger,businessWrites:0,messagesSent:0};
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-two-stage/aiservice-src/.scratch/assist-two-stage/production-dom.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
