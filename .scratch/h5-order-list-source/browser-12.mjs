const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>{
 const input=document.querySelector('input[name="operatorInfo"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'【测试勿施工】PC修改后H5详情实时回读-20261216-v2');
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.innerText==='保存工单信息').click());
await page.waitForFunction(()=>document.querySelector('[data-sonner-toaster]')?.innerText.includes('已保存') || !document.querySelector('input[name="operatorInfo"]'),undefined,{timeout:30000});
const result=await page.evaluate(()=>({at:new Date().toISOString(),notifications:document.querySelector('[data-sonner-toaster]')?.innerText,dialogs:[...document.querySelectorAll('[role="dialog"]')].map(el=>el.innerText)}));
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/pc-page-edit.json',JSON.stringify(result,null,2));
console.log(result);
