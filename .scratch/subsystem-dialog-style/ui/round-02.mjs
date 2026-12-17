import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-dialog-style/aiservice-src/.scratch/subsystem-dialog-style';
const task=await useTaskSpace('创建子系统界面样式-20261217');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await page.reload();
await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(n=>n.textContent==='创建子系统'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('#subsystem-project'));
await page.waitForFunction(()=>document.querySelector('#subsystem-project').textContent.includes('请选择所属项目'));
const rows=[];
for(const [width,height] of [[320,640],[390,844],[768,900],[1440,900],[1280,600]]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
 await page.waitForFunction(()=>{const d=document.querySelector('[role="dialog"]');return parseFloat(getComputedStyle(d).maxHeight)<=innerHeight&&d.getAnimations().every(a=>a.playState!=='running');});
 const row=await page.evaluate(()=>{
  const dialog=document.querySelector('[role="dialog"]'),r=dialog.getBoundingClientRect();
  const footer=dialog.querySelector('[data-slot="dialog-footer"]').getBoundingClientRect();
  const body=dialog.querySelector('[data-subsystem-create-body]');
  const form=dialog.querySelector('form');
  const fields=[...form.querySelectorAll('[data-slot="select-trigger"]')].map(n=>{const b=n.getBoundingClientRect();return {name:n.getAttribute('aria-label'),width:b.width,height:b.height,parentWidth:n.parentElement.getBoundingClientRect().width,text:n.textContent};});
  return {viewport:{width:innerWidth,height:innerHeight},dialog:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width},footer:{top:footer.top,bottom:footer.bottom},bodyScrollable:body.scrollHeight>body.clientHeight,grid:getComputedStyle(form).gridTemplateColumns,fields};
 });
 if(row.dialog.left<0||row.dialog.right>width+1||row.dialog.top<0||row.dialog.bottom>height+1||row.footer.bottom>height+1||row.fields.some(f=>f.width<f.parentWidth-2||f.height<43.9))throw Error(JSON.stringify(row));
 rows.push(row);
 if(width===1440)await page.screenshot({path:dir+'/ui/desktop.png'});
 if(width===390)await page.screenshot({path:dir+'/ui/mobile.png'});
}
await fs.writeFile(dir+'/layout.json',JSON.stringify(rows,null,2));
console.log(rows);
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
await page.evaluate(()=>document.querySelector('#subsystem-project').click());
console.log(await page.snapshot({scope:'full_page'}));
