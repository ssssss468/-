import fs from "node:fs/promises";
const task = await useTaskSpace("construction-review-edit-qa-20261216");
const page = task.page("p1");
const report={at:new Date().toISOString(),results:[]};
async function read(label) {
  const snapshot=await page.evaluate(async()=>({
    body:document.body.innerText,
    result:document.querySelector('select[aria-label="审核结果"]')?.value,
    reason:document.querySelector('section[aria-label="施工审核结果"] textarea')?.value,
    button:[...document.querySelectorAll('section[aria-label="施工审核结果"] button')].map(button=>({text:button.textContent,disabled:button.disabled})),
    renderErrors:window.qa.renderErrors,
    server:await window.qa.state(),
  }));
  if(snapshot.renderErrors.length)throw Error("render error "+snapshot.renderErrors.join(";"));
  report.results.push({label,...snapshot});
  return snapshot;
}
async function select(value) {
  await page.evaluate(value=>{
    const field=document.querySelector('select[aria-label="审核结果"]');
    field.value=value;field.dispatchEvent(new Event("change",{bubbles:true}));
  },value);
}
async function fill(value) {
  await page.evaluate(value=>{
    const field=document.querySelector('section[aria-label="施工审核结果"] textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,value);
    field.dispatchEvent(new Event("input",{bubbles:true}));
  },value);
}
async function submit(value,reason) {
  await page.evaluate(()=>[...document.querySelectorAll('section[aria-label="施工审核结果"] button')].find(button=>/提交审核结果|保存审核结果/.test(button.textContent)).click());
  await page.waitForFunction(({value,reason})=>{
    const section=document.querySelector('section[aria-label="施工审核结果"]');
    return section?.querySelector("select")?.value===value&&section?.querySelector("textarea")?.value===reason&&[...section.querySelectorAll("button")].some(button=>button.textContent==="保存审核结果"&&button.disabled);
  },{value,reason});
}
async function reopen(value,reason) {
  await page.reload();
  await page.waitForFunction(({value,reason})=>{
    const section=document.querySelector('section[aria-label="施工审核结果"]');
    return section?.querySelector("select")?.value===value&&section?.querySelector("textarea")?.value===reason;
  },{value,reason});
}
await read("初审待审核仍有提交按钮");
await select("approved");
await fill("初审资料核对通过");
await submit("approved","初审资料核对通过");
let current=await read("初审通过保存后底部保留结果及按钮");
if(current.server.document.execution.state.review.result!=="approved"||!current.button.some(button=>button.text==="保存审核结果"))throw Error("approval save failed");
await reopen("approved","初审资料核对通过");
await read("通过后刷新重开回显原结果及说明");
await select("rejected");
await fill("");
current=await read("不通过原因必填时禁用保存");
if(!current.button[0].disabled)throw Error("empty rejection reason allowed");
await fill("完工照片缺少铭牌，请补齐");
await submit("rejected","完工照片缺少铭牌，请补齐");
await reopen("rejected","完工照片缺少铭牌，请补齐");
current=await read("更改不通过并刷新保留结果和原因");
if(current.server.document.ticket.currentNode!=="construction")throw Error("fixture rejected result not persisted");
await select("approved");
await fill("复核照片齐全");
await submit("approved","复核照片齐全");
await reopen("approved","复核照片齐全");
await read("再次改为通过后刷新保留");
await fill("更正审核说明，结论维持通过");
await submit("approved","更正审核说明，结论维持通过");
await reopen("approved","更正审核说明，结论维持通过");
current=await read("同结论说明可更正并持久重开");
if(current.server.document.execution.state.reviewHistory.length!==4)throw Error("fixture expected 4 isolated saves");
if(!current.button[0].disabled)throw Error("unchanged result should disable duplicate save");
report.summary={isolatedReviewChanges:4,approvedReopen:true,rejectedReopen:true,notesReopen:true,renderErrors:0};
await fs.writeFile("C:/Users/AZP-G0568/.codex/worktrees/ais-review-result-edit/aiservice-src/.scratch/construction-review-edit/qa/ui-flow.json",JSON.stringify(report,null,2));
console.log(report.results.map(result=>({label:result.label,result:result.result,reason:result.reason,button:result.button,revision:result.server.document.revision})));
