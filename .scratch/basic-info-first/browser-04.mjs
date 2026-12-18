import fs from 'node:fs/promises';
const task=await useTaskSpace('basic-info-first-20261216');const p=task.page('p1');const results=[];
const check=(ok,msg)=>{if(!ok)throw Error(msg);results.push(msg)};
for(const route of ['pc','edit']){
 await p.goto('http://127.0.0.1:5278/'+route);await p.waitForFunction(()=>document.body.innerText.includes('基础信息')&&document.body.innerText.includes('服务商信息'));
 const order=await p.evaluate(()=>[...document.querySelectorAll('.tracking-tight')].map(x=>x.textContent));
 check(JSON.stringify(order.slice(0,3))===JSON.stringify(['基础信息','服务商信息','服务信息']),route+' three cards in required order');
 check(await p.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.textContent==='转派').length===3),route+' three role buttons retained');
 await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='转派').click());await p.waitForFunction(()=>!!document.querySelector('[role=dialog]'));
 check(await p.evaluate(()=>document.querySelector('[role=dialog]').innerText.includes('转派施工服务商')),route+' original transfer opens');
 await p.evaluate(()=>document.querySelector('[data-slot=dialog-close]').click());await p.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 check(await p.evaluate(()=>window.fixture.writes===0),route+' open and close produce zero writes');
 for(const width of [390,1440]){
  await p.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route+' no overflow at '+width);
 }
}
await p.goto('http://127.0.0.1:5278/provider/fixture');await p.waitForFunction(()=>document.body.innerText.includes('查看工单'));
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='查看工单').click());await p.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
const titles=await p.evaluate(()=>[...document.querySelectorAll('[role=dialog] .tracking-tight')].map(x=>x.textContent));
check(titles[0]==='基础信息'&&titles[1]==='服务商信息'&&titles.at(-1)==='服务信息','provider details base first and provider second');
check(await p.evaluate(()=>['工单号','工单标题','创建时间','合同名称','施工服务商','调试服务商','协助调试服务商','验收附件'].every(t=>document.querySelector('[role=dialog]').textContent.includes(t))),'provider metadata and attachment section retained');
await p.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'provider narrow width no overflow');
check(await p.evaluate(()=>window.fixture.writes===0),'provider readonly zero writes');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-basic-info-first/aiservice-src/.scratch/basic-info-first/dom-results.json',JSON.stringify({at:new Date().toISOString(),results,isolated:true},null,2));
console.log(results);


