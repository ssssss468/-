import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src/.scratch/subsystem-create-design/ui';
const task=await useTaskSpace('subsystem-create-development-20261216');
const page=task.page('p1');
await page.goto('http://127.0.0.1:5296');
await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(node=>node.textContent==='创建子系统'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
async function choose(label,text){
  await page.evaluate(label=>document.querySelector('button[aria-label="'+label+'"]').click(),label);
  await page.waitForFunction(text=>[...document.querySelectorAll('[role="option"]')].some(node=>node.textContent===text),text);
  await page.evaluate(text=>[...document.querySelectorAll('[role="option"]')].find(node=>node.textContent===text).click(),text);
}
await choose('所属项目','隔离项目');
await choose('软件类型','ACMS');
await choose('软件系统','车位引导系统');
const softwareCleared=await page.evaluate(()=>!document.querySelector('button[aria-label="软件类型"]').textContent.includes('ACMS'));
await choose('软件类型','MPGS');
await page.fetch('/__mode?mode=reject');
await page.evaluate(()=>document.querySelector('[role="dialog"] button[type="submit"]').click());
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"] [role="alert"]'));
const rejected=await page.evaluate(async()=>({
  editable:!document.querySelector('button[aria-label="软件类型"]').disabled,
  text:document.querySelector('[role="dialog"]').innerText,
  evidence:await fetch('/__evidence').then(response=>response.json()),
}));
if(!softwareCleared||!rejected.editable||rejected.evidence.rows.length)throw Error('Explicit rejection recovery failed');
await choose('软件类型','PGS');
await page.evaluate(()=>document.querySelector('[role="dialog"] button[type="submit"]').click());
await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('子系统已创建'));
const success=await page.evaluate(async()=>fetch('/__evidence').then(response=>response.json()));
if(success.rows.length!==1||success.rows[0].fields['软件类型']!=='PGS')throw Error('Corrected create failed');
if(success.requests.filter(request=>request.method==='POST')[0].body.requestId===success.requests.filter(request=>request.method==='POST')[1].body.requestId)throw Error('Rejected request did not reset identity');
await page.evaluate(()=>[...document.querySelector('[role="dialog"]').querySelectorAll('button')].find(node=>node.textContent==='完成').click());
await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
const mobile=await page.evaluate(()=>{
  const dialog=document.querySelector('[role="dialog"]'),box=dialog.getBoundingClientRect();
  return {width:innerWidth,dialogWidth:box.width,left:box.left,right:box.right,noOverflow:box.left>=0&&box.right<=innerWidth+1};
});
if(!mobile.noOverflow)throw Error('Mobile dialog overflows');
await page.screenshot({path:dir+'/create-390.png'});
await fs.writeFile(dir+'/browser-reject-mobile.json',JSON.stringify({softwareCleared,rejected,success,mobile,checks:{softwareClear:true,explicitRejectNoWrite:true,editableAfterReject:true,correctedCreate:true,newRequestAfterRejected:true,mobileNoOverflow:true},productionWrites:0},null,2));
console.log({softwareCleared,explicitRejectNoWrite:true,correctedCreate:true,mobile});
