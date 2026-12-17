import fs from 'node:fs/promises';
const t=await useTaskSpace('assist-eligibility-20261217');const p=t.page('p1');
await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/d3fd654a-d01e-49b3-9f90-27a4edea3004');await p.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
const list=await p.evaluate(async()=>{const r=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/tickets?ticketType=delivery&pageSize=100&page=1',{headers:{'x-suda-csrf-token':window.csrfToken}});return {status:r.status,body:await r.json()};});
if(list.status!==200)throw Error('list failed');
const early=list.body.items.filter(x=>['pending_project','pending_dispatch'].includes(x.status)&&x.dispatchMode!=='none').slice(0,4);
const blocked=list.body.items.filter(x=>x.dispatchMode!=='none'&&(x.currentNode==='acceptance'||['completed','closed','cancelled'].includes(x.status))).slice(0,2);
const results=[];
for(const row of [...early,...blocked]){
 const r=await p.evaluate(async id=>{const r=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/debugging/tickets/'+id+'/assist-debug',{headers:{'x-suda-csrf-token':window.csrfToken}});return {status:r.status,body:await r.json()};},row.id);
 if(r.status!==200)throw Error('assistInfo failed');const shouldAllow=['pending_project','pending_dispatch'].includes(row.status);
 if(r.body.canAssist!==shouldAllow)throw Error('Eligibility mismatch '+JSON.stringify(row));
 if(!shouldAllow&&!r.body.assistBlockedReason)throw Error('reason missing');
 results.push({id:row.id,ticketNo:row.ticketNo,status:row.status,projectId:row.projectId,canAssist:r.body.canAssist,reason:r.body.assistBlockedReason});
}
if(!early.length)throw Error('no early real order tested');
for(const row of [early[0],blocked[0]].filter(Boolean)){
 await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/'+row.id);await p.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
 const info=results.find(x=>x.id===row.id);
 if(info.reason?.includes('无需调试')){if(await p.evaluate(()=>[...document.querySelectorAll('p')].some(n=>n.textContent==='协助调试服务商')))throw Error('inapplicable field shown');continue;}
 await p.evaluate(()=>{const label=[...document.querySelectorAll('p')].find(n=>n.textContent==='协助调试服务商');label.parentElement.parentElement.querySelector('button').click();});
 await p.waitForFunction(()=>document.querySelector('[role=dialog]')&&!document.body.textContent.includes('正在读取协助派单信息'));
 const text=await p.evaluate(()=>document.querySelector('[role=dialog]').innerText);
 if(info.canAssist&&!text.includes('确认指派并推送'))throw Error('early form missing');
 if(!info.canAssist&&!text.includes(info.reason))throw Error('reason not rendered');
 await p.evaluate(()=>[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='取消').click());await p.waitForFunction(()=>!document.querySelector('[role=dialog]'));
}
const assets=await p.evaluate(()=>[...document.scripts].map(n=>n.src).filter(s=>s.includes('/assets/index-')));
if(!assets.some(s=>s.includes('654c99ce6d81eb686e9102e53a03efdb74841475')))throw Error('release asset mismatch');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-eligibility/aiservice-src/.scratch/assist-eligibility/production.json',JSON.stringify({at:new Date().toISOString(),results,assets,businessWrites:0,notificationsSent:0},null,2));console.log(results);

