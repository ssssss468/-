import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await fetch('http://127.0.0.1:5194/qa/control',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reset:true})});
await page.goto('http://127.0.0.1:5194/delivery/associate/isolated-grid');
await page.waitForFunction(()=>document.body.textContent.includes('关联项目和子系统'));
const results=[];
for(const width of [320,360,390,768,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 results.push(await page.evaluate(()=>({page:'项目关联',width:innerWidth,scrollWidth:document.documentElement.scrollWidth})));
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
console.log(await page.snapshot({scope:'full_page'}));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='确认关联并回填工单').click());
await page.waitForFunction(()=>document.body.textContent.includes('已关联项目')&&!!document.querySelector('[aria-label="子系统关联"]'));
results.push(await page.evaluate(()=>({page:'关联保存后',width:innerWidth,scrollWidth:document.documentElement.scrollWidth,saved:document.body.textContent.includes('已关联项目')})));
for(const r of results)if(r.scrollWidth>r.width+1)throw Error(JSON.stringify(r));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-association.json',JSON.stringify(results,null,2));
console.log(results);
await page.goto('http://127.0.0.1:5397/delivery/provider-assignment/isolated-dispatch');
await page.waitForFunction(()=>document.body.textContent.includes('隔离派单项目'));
console.log(await page.snapshot({scope:'full_page'}));
