import fs from 'node:fs/promises';
const state = JSON.parse(await fs.readFile('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const cookies = (Array.isArray(state)?state:state.cookies).filter(c => c.domain.includes('feishuapp.com'));
const headers = {cookie:cookies.map(c=>`${c.name}=${c.value}`).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const paths=['/api/delivery-migrated/tickets?ticketType=delivery&page=1&pageSize=100','/api/delivery-migrated/mobile-work','/api/delivery-migrated/review-scenes/mobile-work?role=worker'];
const results=await Promise.all(paths.map(async path=>{
 const r=await fetch(base+path,{headers,signal:AbortSignal.timeout(90000)});
 const text=await r.text();
 let body;try{body=JSON.parse(text)}catch{body={nonJson:true}};
 const list=Array.isArray(body)?body:body.items??[];
 return {path,status:r.status,total:body.total??list.length,items:list.map(x=>({id:x.id,ticketNo:x.ticketNo,status:x.status,currentNode:x.currentNode,createdAt:x.createdAt,tasks:x.tasks?.map(t=>({id:t.id,progress:t.progress}))})),error:r.ok?undefined:body};
}));
await fs.writeFile(new URL('./production-readback.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),results},null,2));
console.log(JSON.stringify(results.map(r=>({...r,items:r.items.slice(0,6)})),null,2));
const sampleIds=['9f31c945-27e0-4de1-830e-d783c2b7fd72','0e25751b-0f74-4dee-ab37-b9ce727b37b9'];
const details=await Promise.all(sampleIds.map(async id=>{
 const rows=await Promise.all(['/tickets/','/delivery/tickets/','/mobile-work/'].map(async prefix=>{
  const r=await fetch(base+'/api/delivery-migrated'+prefix+id+(prefix==='/delivery/tickets/'?'/fields':''),{headers,signal:AbortSignal.timeout(90000)});
  let b;try{b=await r.json()}catch{b={nonJson:true}}
  const values=b.values??{};
  return {prefix,status:r.status,id:b.id,ticketNo:b.ticketNo,ticketStatus:b.status,handlerStaffId:b.handlerStaffId,handlerStaffName:b.handlerStaffName,constructionStaffId:values.constructionStaffId,debugStaffId:values.debugStaffId,tasks:b.tasks?.map(t=>({id:t.id,progress:t.progress})),logs:b.logs?.slice(0,6).map(l=>({action:l.action,content:l.content,createdAt:l.createdAt})),error:r.ok?undefined:b};
 }));return {id,rows};
}));
await fs.writeFile(new URL('./production-details.json',import.meta.url),JSON.stringify(details,null,2));
console.log(JSON.stringify(details,null,2));
