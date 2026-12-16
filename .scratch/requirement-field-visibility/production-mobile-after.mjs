const task=await useTaskSpace('requirement-field-visibility-20261216');
const page=task.page('p2');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
await page.evaluate(() => {
  const doc=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  const button=[...doc.querySelectorAll('button')].find(node=>node.textContent.trim()==='查看工单');
  if (!button || button.getAttribute('data-idx')!=='0') throw Error('Observed first SC-067 detail action is unavailable');
  button.click();
});
await page.waitForFunction(() => {
  const doc=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  return doc.getElementById('dtNo')?.textContent==='SC-202612-067'
    && doc.getElementById('dtBody')?.innerText.includes('施工要求');
},undefined,{timeout:20000});
const result=await page.evaluate(() => {
  const doc=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  const text=doc.getElementById('dtBody').innerText;
  const labels=['施工服务商','调试服务商','协助调试服务商','预期施工开始时间','预期施工结束时间','施工清单','施工交底资料','调试交底资料'];
  return {
    ticket:doc.getElementById('dtNo').textContent,
    present:Object.fromEntries(labels.map(label=>[label,text.includes(label)])),
    basis:{construction:text.includes('无需施工'),debugging:text.includes('无需调试')},
    hasServiceAddress:text.includes('服务地址'),hasContract:text.includes('销售合同'),
    dialogOpen:doc.getElementById('detailSheet').classList.contains('show'),
    viewportWidth:innerWidth,source:'production H5 actual detail open and GET',writes:0,
  };
});
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility/evidence/production-mobile-after.json',JSON.stringify(result,null,2));
const assert=await import('node:assert/strict');
assert.equal(Object.values(result.present).some(Boolean),false);
assert.equal(result.viewportWidth,390);
assert.equal(result.basis.construction&&result.basis.debugging&&result.hasServiceAddress&&result.hasContract&&result.dialogOpen,true);
console.log(result);
console.log({screenshot:await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility/verify/production-mobile-sc067-after.png'})});
