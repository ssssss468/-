import fs from "node:fs/promises";
const task = await useTaskSpace("construction-review-edit-qa-20261216");
const page = task.page("p1");
const report={at:new Date().toISOString(),results:[]};
async function read(label) {
  const result=await page.evaluate(async()=>({
    body:document.body.innerText,
    result:document.querySelector('select[aria-label="审核结果"]')?.value,
    reason:document.querySelector('section[aria-label="施工审核结果"] textarea')?.value,
    successToasts:[...document.querySelectorAll('[data-sonner-toast][data-type="success"]')].map(node=>node.textContent),
    renderErrors:window.qa.renderErrors,server:await window.qa.state(),
  }));
  if(result.renderErrors.length)throw Error("render error");
  report.results.push({label,...result});return result;
}
async function fill(value) {
  await page.evaluate(value=>{
    const field=document.querySelector('section[aria-label="施工审核结果"] textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,value);
    field.dispatchEvent(new Event("input",{bubbles:true}));
  },value);
}
for(const status of [409,403,500]) {
  await page.reload();
  await page.waitForFunction(()=>!!document.querySelector('select[aria-label="审核结果"]'));
  await page.evaluate(status=>window.qa.control({nextFailure:status}),status);
  const reason="失败"+status+"时保留本地审核说明";
  await fill(reason);
  await page.evaluate(()=>[...document.querySelectorAll('section[aria-label="施工审核结果"] button')].find(button=>button.textContent==="保存审核结果").click());
  await page.waitForFunction(status=>document.body.textContent.includes(status===409?"工单已更新":status===403?"仅施工审核群成员":"审核结果保存失败"),status);
  const result=await read("保存"+status+"保留填写且不误报成功");
  if(result.reason!==reason||result.successToasts.length||result.server.document.execution.state.review.reason===reason)throw Error("failed save changed persisted state "+status);
}
await page.evaluate(()=>window.qa.control({readFailure:403}));
await page.reload();
await page.waitForFunction(()=>!!document.querySelector('[role=alert]'));
let current=await read("非审核人403不展示可编辑表单");
if(current.result!==undefined||!current.body.includes("仅施工审核群成员"))throw Error("forbidden read failed");
await page.evaluate(()=>window.qa.control({readFailure:0}));
await page.evaluate(()=>[...document.querySelectorAll("button")].find(button=>button.textContent==="重新加载").click());
await page.waitForFunction(()=>!!document.querySelector('select[aria-label="审核结果"]'));
await read("读取权限恢复后重新加载可继续编辑");
await page.evaluate(()=>window.qa.control({locked:true}));
await page.reload();
await page.waitForFunction(()=>document.body.textContent.includes("调试已有实际办理记录"));
const locked=await page.evaluate(()=>({
  approvedDisabled:document.querySelector('select[aria-label="审核结果"] option[value=approved]').disabled,
  rejectedDisabled:document.querySelector('select[aria-label="审核结果"] option[value=rejected]').disabled,
  reasonDisabled:document.querySelector('section[aria-label="施工审核结果"] textarea').disabled,
}));
if(locked.approvedDisabled||!locked.rejectedDisabled||locked.reasonDisabled)throw Error("downstream guard incorrect");
await fill("下游已办理时更正说明，维持通过");
await page.evaluate(()=>[...document.querySelectorAll('section[aria-label="施工审核结果"] button')].find(button=>button.textContent==="保存审核结果").click());
await page.waitForFunction(()=>document.querySelector('section[aria-label="施工审核结果"] textarea')?.value==="下游已办理时更正说明，维持通过"&&[...document.querySelectorAll('section[aria-label="施工审核结果"] button')].some(button=>button.disabled));
await page.reload();
await page.waitForFunction(()=>document.querySelector('section[aria-label="施工审核结果"] textarea')?.value==="下游已办理时更正说明，维持通过");
current=await read("下游锁定相反结论但说明更正及刷新可用");
if(current.server.document.execution.state.review.result!=="approved")throw Error("downstream conclusion changed");
await page.cdp("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
const mobile=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,hasResult:!!document.querySelector('select[aria-label="审核结果"]'),hasSave:[...document.querySelectorAll("button")].some(button=>button.textContent==="保存审核结果")}));
if(mobile.scrollWidth>mobile.width+2||!mobile.hasResult||!mobile.hasSave)throw Error("mobile overflow or missing controls");
await read("390手机宽度仍保留审核控件");
const history=await page.evaluate(()=>{
  const summary=[...document.querySelectorAll("summary")].find(node=>node.textContent.includes("审核变更记录"));
  summary?.click();
  return {present:!!summary,label:summary?.textContent,rows:summary?.parentElement.querySelectorAll("li").length};
});
if(!history.present||history.rows!==5)throw Error("review history rows missing");
report.summary={failedSaves:3,forbiddenRead:true,retryRecovered:true,locked,history,mobile,renderErrors:0};
await fs.writeFile("C:/Users/AZP-G0568/.codex/worktrees/ais-review-result-edit/aiservice-src/.scratch/construction-review-edit/qa/ui-boundaries.json",JSON.stringify(report,null,2));
console.log(report.summary);
