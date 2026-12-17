import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-dialog-style/aiservice-src/.scratch/subsystem-dialog-style';
const task=await useTaskSpace('创建子系统界面样式-20261217'),page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await page.reload();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(n=>n.textContent.trim()==='创建子系统'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent.trim()==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('[data-subsystem-create-body]'));
const rows=[];
for(const [width,height] of [[1440,900],[390,844],[320,640]]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
 await page.waitForFunction(()=>{const d=document.querySelector('[role="dialog"]');return parseFloat(getComputedStyle(d).maxHeight)<=innerHeight&&d.getAnimations().every(a=>a.playState!=='running');});
 const row=await page.evaluate(()=>{const d=document.querySelector('[role="dialog"]'),r=d.getBoundingClientRect(),f=d.querySelector('[data-slot="dialog-footer"]').getBoundingClientRect();return {viewport:{width:innerWidth,height:innerHeight},dialog:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width},footerBottom:f.bottom,fields:[...d.querySelectorAll('[data-slot="select-trigger"]')].map(n=>({text:n.textContent,width:n.getBoundingClientRect().width,parentWidth:n.parentElement.getBoundingClientRect().width,height:n.getBoundingClientRect().height}))};});
 if(row.dialog.left<0||row.dialog.right>width+1||row.footerBottom>height+1||row.fields.some(f=>f.width<f.parentWidth-2||f.height<44))throw Error(JSON.stringify(row));
 rows.push(row);if(width===1440)await page.screenshot({path:dir+'/ui/production-desktop.png'});if(width===390)await page.screenshot({path:dir+'/ui/production-mobile.png'});
}
await page.evaluate(()=>[...document.querySelectorAll('[role="dialog"] button')].find(n=>n.textContent.trim()==='取消').click());
await fs.writeFile(dir+'/production-layout.json',JSON.stringify({rows,businessWrites:0,productionCreateSubmitted:false},null,2));
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log(await page.snapshot({scope:'full_page'}));
await fs.writeFile(dir+'/online-baseline.json',JSON.stringify(await page.evaluate(()=>({url:location.href,loginRequired:document.body.textContent.includes('登录'),synced:false})),null,2));
console.log(rows);
