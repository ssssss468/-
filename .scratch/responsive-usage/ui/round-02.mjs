import fs from 'node:fs/promises';
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.reload();
await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='项目档案');
const results=[];
for(const width of [320,360,390,768,1024,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
 results.push(await page.evaluate(()=>{
  const main=document.querySelector('.service-main').getBoundingClientRect();
  const sidebar=getComputedStyle(document.querySelector('.service-sidebar')).display;
  const toggle=document.querySelector('button[aria-label="打开系统导航"]');
  return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,mainWidth:Math.round(main.width),mainLeft:Math.round(main.left),sidebar,toggleVisible:getComputedStyle(toggle).display!=='none'};
 }));
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>document.querySelector('button[aria-label="打开系统导航"]').click());
await page.waitForFunction(()=>!!document.querySelector('[data-slot="sheet-content"]'));
console.log(await page.snapshot({scope:'full_page'}));
for(const r of results){if(r.scrollWidth>r.width+1||r.width<1024&&(!r.toggleVisible||r.mainLeft!==0)||r.width>=1024&&r.toggleVisible)throw Error(JSON.stringify(r));}
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/ui-widths.json',JSON.stringify(results,null,2));
console.log(results);
