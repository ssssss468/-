import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>{const n=document.querySelector('button[aria-label="协助调试服务商"]');if(n.getAttribute('aria-expanded')!=='true')n.click();});
await page.waitForFunction(()=>!!document.querySelector('[role="option"]'));
await page.evaluate(()=>document.querySelector('[role="option"]').click());
const selected=await page.evaluate(()=>{
 const n=document.querySelector('button[aria-label="协助调试服务商"]'),r=n.getBoundingClientRect();
 return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:r.height,left:r.left,right:r.right,text:n.textContent};
});
if(selected.scrollWidth>320||selected.height<44||selected.right>320)throw Error(JSON.stringify(selected));
await page.evaluate(()=>document.querySelector('form').requestSubmit());
await page.waitForFunction(()=>document.body.textContent.includes('已回填协助调试服务商'));
const rows=[];
for(const width of [320,390,768,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 rows.push(await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth})));
}
for(const r of rows)if(r.scrollWidth>r.width+1)throw Error(JSON.stringify(r));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-assist.json',JSON.stringify({selected,rows,saved:true,boundary:'actual components; SDK returns isolated fixture data, no production notification'},null,2));
console.log({selected,rows});
