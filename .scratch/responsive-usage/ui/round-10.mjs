import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>{const n=document.querySelector('button[aria-label="新的外部调试服务商"]');if(n.getAttribute('aria-expanded')!=='true')n.click();});
await page.waitForFunction(()=>!![...document.querySelectorAll('[role="option"]')].find(n=>n.textContent==='外部承接人'));
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(n=>n.textContent==='外部承接人').click());
await page.evaluate(()=>document.querySelector('button[aria-label="调试交底资料"]').click());
await page.waitForFunction(()=>!![...document.querySelectorAll('[role="option"]')].find(n=>n.textContent==='智汇云系统BEM调试手册-V1.13.pdf'));
const popup=await page.evaluate(()=>{const n=document.querySelector('[role="listbox"]'),r=n.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};});
if(popup.left<0||popup.right>320)throw Error(JSON.stringify(popup));
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(n=>n.textContent==='智汇云系统BEM调试手册-V1.13.pdf').click());
await page.evaluate(()=>document.querySelector('form').requestSubmit());
await page.waitForFunction(()=>document.body.textContent.includes('调试服务商已回填为'));
const rows=[];
for(const width of [320,390,768,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 rows.push(await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,text:document.body.textContent.includes('外部承接人')})));
}
for(const row of rows)if(row.scrollWidth>row.width+1)throw Error(JSON.stringify(row));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-transfer.json',JSON.stringify({popup,rows,saved:true},null,2));
console.log({popup,rows});
