const task = await useTaskSpace('requirement-field-visibility-20261216');
const page = task.page('p2');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1365,height:900,deviceScaleFactor:1,mobile:false});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/4b59ef05-5e3b-4c48-82b8-931bd421d125');
await page.waitForFunction(() => document.body.innerText.includes('基础信息')
  && document.body.innerText.includes('验收要求') && document.body.innerText.includes('无需施工'),
  undefined,{timeout:30000});
const result = await page.evaluate(() => {
  const text=document.body.innerText;
  const labels=['服务商信息','施工服务商','调试服务商','协助调试服务商','预期施工开始时间','预期施工结束时间','施工清单','施工交底资料','调试交底资料'];
  return {
    ticket:'SC-202612-067',present:Object.fromEntries(labels.map(label=>[label,text.includes(label)])),
    basis:{construction:text.includes('无需施工'),debugging:text.includes('无需调试')},
    hasBasicInfo:text.includes('基础信息'),hasServiceInfo:text.includes('服务信息'),
    statusStillPendingAcceptance:text.includes('待验收'),
    source:'production actual React page',writes:0,
  };
});
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility/evidence/production-browser-after.json',JSON.stringify(result,null,2));
const assert=await import('node:assert/strict');
assert.equal(Object.values(result.present).some(Boolean),false);
assert.equal(result.basis.construction&&result.basis.debugging,true);
assert.equal(result.hasBasicInfo&&result.hasServiceInfo&&result.statusStillPendingAcceptance,true);
console.log(result);
console.log({screenshot:await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility/verify/production-sc067-after.png',fullPage:true})});
console.log(await page.snapshot());
