import fs from "node:fs/promises";
const task = await useTaskSpace("remove-old-dispatch-20261216");
const page = task.page("p1");
const result = await page.evaluate(() => {
  const text=document.body.innerText;
  return {ticketVisible:text.includes("SC-202612-064"),oldPanel:text.includes("调试服务商派单"),oldSubmit:text.includes("提交协助调试服务商"),oldResend:text.includes("补发调试通知"),oldInternalSelect:text.includes("新的内部调试服务商"),providerFields:["施工服务商","调试服务商","协助调试服务商"].every(label=>text.includes(label)),pageError:text.includes("页面出错了"),scripts:[...document.scripts].map(script=>script.src).filter(src=>src.includes("app_17jva2s4uvj"))};
});
console.log(result);
if (!result.ticketVisible || result.oldPanel || result.oldSubmit || result.oldResend || result.oldInternalSelect || result.pageError || !result.providerFields) throw Error("production panel removal not verified");
await fs.writeFile("C:/Users/AZP-G0568/.codex/worktrees/ais-remove-old-dispatch/aiservice-src/.scratch/remove-old-dispatch/production-dom.json",JSON.stringify({at:new Date().toISOString(),...result,productionWrites:0},null,2));
