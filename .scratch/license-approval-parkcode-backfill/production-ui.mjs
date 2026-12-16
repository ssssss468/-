import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const directory='C:/Users/AZP-G0568/.codex/worktrees/ais-license-parkcode-release/aiservice-src/.scratch/license-approval-parkcode-backfill/';
const readback=JSON.parse(await fs.readFile(directory+'production-readback.json','utf8'));
const task=await createTaskSpace('parkcode-ui-20261216');
const page=task.page('p1');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
await page.goto(base+'/delivery/licenses');
await page.waitForFunction(()=>document.body.textContent.includes('ParkCode回填')||document.body.textContent.includes('登录'),undefined,{timeout:30000});
console.log(await page.snapshot());
const license=await page.evaluate(()=>({
  url:location.href,
  headers:[...document.querySelectorAll('th')].map(element=>element.textContent.trim()),
  empty:document.body.textContent.includes('暂无申请记录'),
  loginRequired:/\/login|\/sign-in/.test(location.pathname),
}));
if(!license.loginRequired){
  assert(license.headers.some(label=>/当前parkcode/i.test(label)));
  assert(license.headers.includes('ParkCode回填'));
}
await page.goto(base+'/delivery/m/work/'+readback.ticketId+'?category=debugging&view=info');
await page.waitForFunction(()=>document.body.textContent.includes('关联子系统')||document.querySelector('[role=alert]')||document.body.textContent.includes('登录'),undefined,{timeout:30000});
console.log(await page.snapshot());
const mobile=await page.evaluate(()=>({
  url:location.href,
  hasTicket:document.body.textContent.includes('SC-202612-064'),
  subsystemRows:[...document.querySelectorAll('.work-details dl > div')].filter(row=>row.querySelector('dt')?.textContent==='关联子系统')
    .map(row=>({label:row.querySelector('dt')?.textContent,value:row.querySelector('dd')?.textContent})),
  alerts:[...document.querySelectorAll('[role=alert]')].map(element=>element.textContent),
  loginRequired:/\/login|\/sign-in/.test(location.pathname),
}));
if(!mobile.loginRequired){
  assert(mobile.hasTicket);
  assert.equal(mobile.subsystemRows.length,1);
  assert(mobile.subsystemRows[0].value);
}
const result={at:new Date().toISOString(),release:readback.release,commit:readback.commit,
  license,mobile,businessWrites:0,approvalInstancesCreated:0,productionApprovedWriteTested:false,
  limitation:'SC064当前无关联子系统，仅验证当前页面入口与空态，未执行真实批准到Base写入A20'};
await fs.writeFile(directory+'production-ui.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
