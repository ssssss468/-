import fs from "node:fs/promises";
const task = await useTaskSpace("construction-review-edit-20261216");
const page = task.page("p1");
const result = await page.evaluate(() => {
  const section = document.querySelector('section[aria-label="施工审核结果"]');
  const resultField = section?.querySelector('select[aria-label="审核结果"]');
  return {
    ticketVisible:document.body.textContent.includes("SC-202612-064"),
    sectionVisible:!!section,
    result:resultField?.value,
    canEdit:resultField ? !resultField.disabled : false,
    saveButton:!![...section?.querySelectorAll("button")??[]].find(button=>button.textContent.includes("保存审核结果")),
    oldEmptyMessage:document.body.textContent.includes("当前无待审核资料，审核结果以工单记录为准"),
    pageError:document.body.textContent.includes("页面出错了"),
    scripts:[...document.scripts].map(script=>script.src).filter(src=>src.includes("app_17jva2s4uvj")),
  };
});
console.log(result);
if (!result.ticketVisible || !result.sectionVisible || result.result !== "approved" || !result.canEdit || !result.saveButton || result.oldEmptyMessage || result.pageError) {
  console.log(await page.snapshot({scope:"full_page"}));
  throw Error("production construction review form acceptance failed");
}
await fs.writeFile("C:/Users/AZP-G0568/.codex/worktrees/ais-review-result-edit/aiservice-src/.scratch/construction-review-edit/production-dom.json",JSON.stringify({at:new Date().toISOString(),...result,productionWrites:0},null,2));
