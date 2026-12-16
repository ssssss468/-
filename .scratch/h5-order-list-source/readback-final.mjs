import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const state=JSON.parse(await fs.readFile('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const cookies=Array.isArray(state)?state:state.cookies;
const headers={cookie:cookies.map(c=>`${c.name}=${c.value}`).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const id='d0b3fa9c-8b1b-44e3-8852-13b11d64fdc5';
const read=async path=>{
 const r=await fetch(base+'/api/delivery-migrated'+path,{headers,signal:AbortSignal.timeout(45000)});
 return {status:r.status,cacheControl:r.headers.get('cache-control'),body:await r.json()};
};
const reverseId='6117f95c-c060-455b-aca4-4c71a29240d1';
const [context,list,tasks,fields,denied,job,reverseFields,reverseJob]=await Promise.all([
 read('/mobile-work/context'),read('/tickets?ticketType=delivery&page=1&pageSize=100'),
 read('/mobile-work'),read('/delivery/tickets/'+id+'/fields'),read('/mobile-work/'+id),read('/project-association/'+id),
 read('/delivery/tickets/'+reverseId+'/fields'),read('/project-association/'+reverseId),
]);
assert.equal(context.status,200);assert.equal(context.body.canManage,true);
assert.equal(list.status,200);assert(list.body.items.some(t=>t.id===id&&t.ticketNo==='SC-202612-065'));
assert.equal(tasks.status,200);assert(!tasks.body.some(t=>[id,reverseId].includes(t.id)));assert(tasks.body.some(t=>t.ticketNo==='SC-202612-064'));
assert.equal(denied.status,403);assert.equal(fields.status,200);
assert.equal(fields.body.values.operatorInfo,'【测试勿施工】PC修改后H5关闭重开实时回读-20261216-v3');
assert(list.body.items.some(t=>t.id===reverseId&&t.ticketNo==='SC-202612-066'));
assert.equal(reverseFields.status,200);
assert.equal(reverseFields.body.values.operatorInfo,'【测试勿施工】H5创建至PC同源验证-20261216');
const pcRow=list.body.items.find(t=>t.id===id);
assert.equal(pcRow.serviceAddress,fields.body.values.serviceAddress);
assert(pcRow.serviceAddress);
const result={at:new Date().toISOString(),context:{status:context.status,cacheControl:context.cacheControl,...context.body},
 pc:{status:list.status,total:list.body.total,sameIdFound:true,serviceAddress:pcRow.serviceAddress},tasks:{status:tasks.status,total:tasks.body.length,pendingProjectExcluded:true,existing064Visible:true},
 fields:{status:fields.status,ticketId:fields.body.ticketId,revision:fields.body.revision,operatorInfo:fields.body.values.operatorInfo},
 unassignedDetail:{status:denied.status},association:{status:job.status,card:job.body.job?.card,state:job.body.job?.state},
 reverse:{id:reverseId,fieldsStatus:reverseFields.status,operatorInfo:reverseFields.body.values.operatorInfo,associationCard:reverseJob.body.job?.card,associationState:reverseJob.body.job?.state},productionWrites:0};
await fs.writeFile(new URL('./production-final-readback.json',import.meta.url),JSON.stringify(result,null,2));
console.log(result);
