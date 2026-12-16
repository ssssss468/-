import fs from 'node:fs/promises';
const task=await useTaskSpace('basic-info-first-20261216');const p=task.page('p1');const results=[];
const read=()=>p.evaluate(()=>({titles:[...document.querySelectorAll('.tracking-tight')].map(n=>n.textContent).filter(t=>['基础信息','服务商信息','服务信息'].includes(t)),url:location.href,assets:[...document.scripts].map(s=>s.src).filter(s=>s.includes('/assets/index-')),providers:['施工服务商','调试服务商','协助调试服务商'].every(t=>document.body.innerText.includes(t))}));
for(const id of ['4b59ef05-5e3b-4c48-82b8-931bd421d125','d3fd654a-d01e-49b3-9f90-27a4edea3004']){
 await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/'+id);await p.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
 const data=await read();if(JSON.stringify(data.titles)!==JSON.stringify(['基础信息','服务商信息','服务信息']))throw Error('Production order incorrect '+JSON.stringify(data));if(!data.providers)throw Error('provider labels missing');if(!data.assets.some(s=>s.includes('1fc5bc83e0ed09f144e2c39342d4dee84da0b5a4')))throw Error('wrong production commit');results.push(data);
}
await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/provider-assignment/d3fd654a-d01e-49b3-9f90-27a4edea3004');await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='查看工单'));
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='查看工单').click());await p.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
const modal=await read();if(JSON.stringify(modal.titles)!==JSON.stringify(['基础信息','服务商信息','服务信息']))throw Error('Production provider modal order incorrect');results.push(modal);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-basic-info-first/aiservice-src/.scratch/basic-info-first/production.json',JSON.stringify({at:new Date().toISOString(),businessWrites:0,results},null,2));console.log(results);
await p.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');console.log((await p.snapshot()).slice(0,1000));
