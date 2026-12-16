import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage';
const release=JSON.parse(await fs.readFile(dir+'/release.json','utf8')).data;
if(release.status!=='finished')throw Error('Release not finished');
const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const rows=[];
for(const route of ['/projects','/delivery/tickets/delivery','/permissions']){
 await page.goto(base+route);
 await page.waitForFunction(()=>!!document.querySelector('.service-main')&&!document.body.textContent.includes('正在载入工作台'));
 if(route==='/permissions')await page.waitForFunction(()=>!document.body.textContent.includes('正在读取成员'));
 for(const width of [320,390,768,1440]){
  await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<1024});
  rows.push(await page.evaluate(()=>{
   const m=document.querySelector('.service-main').getBoundingClientRect();
   const trigger=document.querySelector('button[aria-label="打开系统导航"]');
   return {path:location.pathname,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,mainLeft:m.left,toggleVisible:!!trigger&&getComputedStyle(trigger).display!=='none',hasError:document.body.textContent.includes('无权访问此页面')};
  }));
 }
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>document.querySelector('button[aria-label="打开系统导航"]').click());
await page.waitForFunction(()=>!!document.querySelector('[data-slot="sheet-content"]'));
const nav=await page.evaluate(()=>({text:document.querySelector('[data-slot="sheet-content"]').textContent,labelsVisible:[...document.querySelectorAll('[data-slot="sheet-content"] .service-nav span')].every(n=>getComputedStyle(n).display!=='none')}));
await page.evaluate(()=>document.querySelector('[data-slot="sheet-content"] a[href$="/projects"]').click());
await page.waitForFunction(()=>!document.querySelector('[data-slot="sheet-content"]'));
await page.goto(base+'/delivery/m/start');
await page.waitForFunction(()=>document.body.textContent.includes('工单服务'));
const entry=await page.evaluate(()=>({created:!!document.querySelector('a[href$="/delivery/m/create"]'),tasks:!!document.querySelector('a[href$="/delivery/m"]'),width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
await page.goto(base+'/delivery/m');
await page.waitForFunction(()=>!!document.querySelector('.work-filters'));
const myWork=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,filters:getComputedStyle(document.querySelector('.work-filters')).gridTemplateColumns,hasBasicReturn:document.body.textContent.includes('返回客户端首页')}));
const assets=await page.evaluate(()=>[...document.scripts].map(n=>n.src).filter(s=>s.includes('/client/assets/')));
const result={at:new Date().toISOString(),release,rows,nav,entry,myWork,assets,versionMatches:assets.some(s=>s.includes(release.commit_id)),businessWrites:0};
await fs.writeFile(dir+'/production.json',JSON.stringify(result,null,2));
console.log(result);
for(const row of rows)if(row.scrollWidth>row.width+1)throw Error('Production overflow '+JSON.stringify(row));
if(!result.versionMatches||!nav.labelsVisible||!entry.created||!myWork.hasBasicReturn)throw Error('Production responsive check failed');
