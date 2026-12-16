import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-debug-draft-without-subsystems/aiservice-src/.scratch/debug-draft-without-subsystems';
const release=JSON.parse(await fs.readFile(dir+'/release.json','utf8')).data;
if(release.status!=='finished')throw Error('Release is not finished');
const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
await page.goto(base+'/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.textContent.includes('调试执行情况'));
const result=await page.evaluate(async(commit)=>{
 const ids=['9f31c945-27e0-4de1-830e-d783c2b7fd72','88de5e08-5e27-4576-83a2-360beed46142','788c444a-1114-4be4-9b20-6a732b281435'];
 const docs=[];
 for(const id of ids){
   const r=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/debugging/tickets/'+id,{headers:{'x-suda-csrf-token':window.csrfToken}});
   const d=await r.json();
   docs.push({id,http:r.status,revision:d.revision,status:d.status,currentNode:d.currentNode,canEdit:d.canEdit,subsystems:d.fields?.values?.subsystemIds?.length,visits:d.state?.visits?.length,receiptAt:d.state?.receiptAt});
 }
 const assets=[...document.scripts].map(s=>s.src).filter(s=>s.includes('/client/assets/'));
 const asset=assets.find(s=>s.includes(commit)&&s.includes('/index-')&&s.endsWith('.js'));
 if(!asset)throw Error('Production asset version mismatch');
 const source=await(await fetch(asset)).text();
 if(!source.includes('可先填写、上传并保存调试资料'))throw Error('Production behavior code missing');
 return {assets,versionMatches:true,behaviorCodePresent:true,docs,businessWrites:0,constructionMessage:document.body.textContent.includes('当前仍在施工环节')};
},release.commit_id);
await fs.writeFile(dir+'/production-after.json',JSON.stringify({at:new Date().toISOString(),release,...result},null,2));
console.log(result);
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log(await page.snapshot());
