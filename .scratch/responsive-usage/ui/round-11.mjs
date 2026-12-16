import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5291/?worklist');
await page.waitForFunction(()=>document.body.textContent.includes('SC-RESPONSIVE-001'));
const rows=[];
for(const width of [320,360,390,768,1024,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 rows.push(await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,filters:getComputedStyle(document.querySelector('.work-filters')).gridTemplateColumns})));
}
for(const r of rows)if(r.scrollWidth>r.width+1)throw Error(JSON.stringify(r));
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>{const n=document.querySelector('select[aria-label="任务类型"]');n.value='debugging';n.dispatchEvent(new Event('change',{bubbles:true}));});
await page.waitForFunction(()=>!document.querySelector('select[aria-label="任务状态"]').disabled);
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='筛选').click());
console.log(await page.snapshot({scope:'full_page'}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-worklist.json',JSON.stringify({rows,typeChanged:true},null,2));
console.log(rows);
