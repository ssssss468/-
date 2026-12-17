import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>{const trigger=document.querySelector('button[aria-label="施工交底资料"]');if(trigger.getAttribute('aria-expanded')!=='true')trigger.click();});
await page.waitForFunction(()=>!![...document.querySelectorAll('[role="option"]')].find(n=>n.textContent.includes('隔离施工交底.pdf')));
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(n=>n.textContent.includes('隔离施工交底.pdf')).click());
await page.waitForFunction(()=>!document.querySelector('[data-slot="select-content"]'));
await page.evaluate(()=>document.querySelector('form').requestSubmit());
await page.waitForFunction(()=>document.body.textContent.includes('服务商已确认并回填工单'));
const rows=[];
for(const width of [320,360,390,768,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 rows.push(await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,saved:document.body.textContent.includes('服务商已确认并回填工单')})));
}
for(const row of rows)if(row.scrollWidth>row.width+1||!row.saved)throw Error(JSON.stringify(row));
await page.reload();
await page.waitForFunction(()=>document.body.textContent.includes('服务商已确认并回填工单'));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-dispatch.json',JSON.stringify({rows,refresh:true,state:JSON.parse((await page.fetch('/qa/state')).body)},null,2));
console.log(rows);
