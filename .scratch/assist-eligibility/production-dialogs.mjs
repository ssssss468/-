import fs from 'node:fs/promises';const t=await useTaskSpace('assist-eligibility-20261217');const p=t.page('p1');const results=[];
for(const [id,expected] of [['d0b3fa9c-8b1b-44e3-8852-13b11d64fdc5','确认指派并推送'],['cae47d2d-a953-4915-a8c2-dc0d230badc0','工单已取消，不能指派协助调试服务商']]){
 await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/'+id);await p.waitForFunction(()=>[...document.querySelectorAll('p')].some(n=>n.textContent==='协助调试服务商'));
 await p.evaluate(()=>{const label=[...document.querySelectorAll('p')].find(n=>n.textContent==='协助调试服务商');label.parentElement.parentElement.querySelector('button').click();});await p.waitForFunction(value=>document.querySelector('[role=dialog]')?.textContent.includes(value),expected);
 const text=await p.evaluate(()=>document.querySelector('[role=dialog]').innerText);results.push({id,expected,text});
 await p.evaluate(()=>[...document.querySelectorAll('[role=dialog] button')].find(n=>n.textContent==='取消').click());
}
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-eligibility/aiservice-src/.scratch/assist-eligibility/production-dialogs.json',JSON.stringify(results,null,2));console.log(results);
