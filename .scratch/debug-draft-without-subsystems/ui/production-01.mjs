import fs from 'node:fs/promises';
const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
const id='9f31c945-27e0-4de1-830e-d783c2b7fd72';
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/'+id+'?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.textContent.includes('调试执行情况'));
const result=await page.evaluate(async()=>{
  const response=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/debugging/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72',{headers:{'x-suda-csrf-token':window.csrfToken}});
  const d=await response.json();
  return {http:response.status,revision:d.revision,status:d.status,currentNode:d.currentNode,canEdit:d.canEdit,subsystems:d.fields?.values?.subsystemIds?.length,visits:d.state?.visits?.length,receiptAt:d.state?.receiptAt,assets:[...document.scripts].map(s=>s.src).filter(s=>s.includes('/client/assets/')),text:document.body.textContent};
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-debug-draft-without-subsystems/aiservice-src/.scratch/debug-draft-without-subsystems/production-before.json',JSON.stringify(result,null,2));
console.log({http:result.http,revision:result.revision,status:result.status,currentNode:result.currentNode,canEdit:result.canEdit,subsystems:result.subsystems,visits:result.visits,receiptAt:result.receiptAt});
