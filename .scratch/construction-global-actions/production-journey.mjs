const fs=await import('node:fs/promises');const task=await useTaskSpace('construction-global-actions');const page=task.page('p1');
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-construction-global-actions/aiservice-src/.scratch/construction-global-actions';
const before=JSON.parse(await fs.readFile(dir+'/production-before.json','utf8'));
await page.reload();await page.waitForFunction(()=>!!document.querySelector('footer[aria-label="施工全局操作"]'));
const assets=await page.evaluate(()=>[...document.scripts].map(s=>s.src).filter(s=>s.includes('/assets/index-')));
if(!assets.some(src=>src.includes('24a5632ed69ae3e0b4e562fdeec1a15fecbf30ec')))throw Error('资源不是本次提交');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});const steps=[];
for(const name of ['预约上门','签到','施工前影像','施工过程影像','完工影像']){
 if(name==='签到'&&before.appointmentAt&&!before.signIn)throw Error('本次只读验证不得自动触发定位');
 await page.evaluate(name=>{const b=[...document.querySelectorAll('nav[aria-label="施工服务进度"] button')].find(b=>b.textContent.includes(name));if(!b||b.disabled)throw Error('节点不可用');b.click()},name);
 const item=await page.evaluate(()=>({footerCount:document.querySelectorAll('footer[aria-label="施工全局操作"]').length,actions:[...document.querySelectorAll('footer[aria-label="施工全局操作"] button')].map(b=>b.textContent.trim()),mainButtons:[...document.querySelectorAll('button')].filter(b=>['暂存','提交','提交施工资料'].includes(b.textContent.trim())).length,nextButtons:[...document.querySelectorAll('button')].filter(b=>/前往施工过程影像|前往完工影像/.test(b.textContent)).length,overflow:document.documentElement.scrollWidth>innerWidth}));
 if(item.footerCount!==1||item.actions.join(',')!=='暂存,提交'||item.mainButtons!==2||item.nextButtons||item.overflow)throw Error('步骤按钮核对失败 '+name+' '+JSON.stringify(item));steps.push({name,...item});
}
await page.evaluate(()=>document.querySelector('footer[aria-label="施工全局操作"]').scrollIntoView({block:'end'}));console.log(await page.screenshot({path:dir+'/production-064-390.png'}));
const after=await page.evaluate(async()=>{const r=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/construction/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72',{headers:{'x-suda-csrf-token':window.csrfToken},signal:AbortSignal.timeout(9000)});const d=await r.json();return {http:r.status,revision:d.revision,appointmentAt:d.appointmentAt,signIn:!!d.state?.signIn,submittedAt:d.state?.submittedAt,historyCount:d.state?.draftSaves?.length};});
if(JSON.stringify(before)!==JSON.stringify(after))throw Error('生产资料发生变化');
const result={at:new Date().toISOString(),ticketNo:'SC-202612-064',assets,steps,before,after,businessWrites:0,passed:true};await fs.writeFile(dir+'/production-dom.json',JSON.stringify(result,null,2));console.log('PASS production064 five steps: exactly global save/submit, no duplicates/next,390 no overflow,revision3 unchanged');
