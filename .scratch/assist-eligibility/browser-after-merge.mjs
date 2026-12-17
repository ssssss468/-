import fs from 'node:fs/promises';
const task=await useTaskSpace('assist-eligibility-20261217');const p=task.page('p1');const results=[];
for(const [status,reason] of [['completed','工单已完成'],['closed','工单已关闭'],['cancelled','工单已取消'],['pending_acceptance','当前处于验收节点'],['pending_project',''],['pending_dispatch','']]){
 await p.goto('http://127.0.0.1:5288/?status='+status);await p.waitForFunction(()=>[...document.querySelectorAll('button')].filter(n=>n.textContent==='转派').length===3);
 await p.evaluate(()=>[...document.querySelectorAll('button')].filter(n=>n.textContent==='转派').at(-1).click());await p.waitForFunction(()=>document.querySelector('[role=dialog]'));
 await p.waitForFunction(()=>!document.body.textContent.includes('正在读取协助派单信息'));
 if(reason){const text=await p.evaluate(()=>document.querySelector('[role=dialog]').innerText);if(!text.includes(reason))throw Error(status+' reason missing '+text);if(await p.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='确认指派并推送')))throw Error('blocked submit still present');}
 else{
  console.log(await p.snapshot());
  await p.evaluate(()=>document.querySelector('[role=dialog] [role=combobox]').click());await p.waitForFunction(()=>[...document.querySelectorAll('[role=option]')].some(n=>n.textContent==='苏柳方'));
  await p.evaluate(()=>[...document.querySelectorAll('[role=option]')].find(n=>n.textContent==='苏柳方').click());
  await p.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='确认指派并推送').click());
  await p.waitForFunction(()=>window.fixture.writes===1);
 }
 results.push({status,reason,passed:true,writes:await p.evaluate(()=>window.fixture.writes)});
 await p.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
 if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('overflow');
}
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-assist-eligibility/aiservice-src/.scratch/assist-eligibility/dom-results.json',JSON.stringify(results,null,2));console.log(results);

