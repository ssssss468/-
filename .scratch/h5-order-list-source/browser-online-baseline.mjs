const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p3');
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log((await page.snapshot({scope:'full_page'})).slice(0,7000));
const fs=await import('node:fs/promises');
const result=await page.evaluate(()=>({at:new Date().toISOString(),url:location.href,title:document.title,text:document.body.innerText.slice(0,3500),editors:document.querySelectorAll('[contenteditable="true"]').length}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/online-baseline-state.json',JSON.stringify(result,null,2));
console.log(result);
