import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const saved=JSON.parse(await fs.readFile('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const cookies=Array.isArray(saved)?saved:saved.cookies;
const headers={
  cookie:cookies.map(c=>`${c.name}=${c.value}`).join('; '),
  'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''
};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const read=async path=>{
  const r=await fetch(base+'/api/delivery-migrated'+path,{headers,signal:AbortSignal.timeout(45000)});
  return {status:r.status,body:await r.json()};
};
const [context,list]=await Promise.all([
  read('/mobile-work/context'),read('/tickets?ticketType=delivery&page=1&pageSize=100')
]);
assert.equal(context.status,200);
assert.equal(context.body.canManage,true);
assert.equal(list.status,200);
const row=list.body.items.find(t=>t.ticketNo==='SC-202612-065')??list.body.items[0];
assert(row?.id);
const [detail,fields]=await Promise.all([
  read('/tickets/'+encodeURIComponent(row.id)),
  read('/delivery/tickets/'+encodeURIComponent(row.id)+'/fields')
]);
assert.equal(detail.status,200);assert.equal(fields.status,200);
const result={
  at:new Date().toISOString(),contextStatus:context.status,canManage:context.body.canManage,
  listStatus:list.status,total:list.body.total,loaded:list.body.items.length,
  detailStatus:detail.status,fieldsStatus:fields.status,
  ticketId:row.id,ticketNo:row.ticketNo,revision:fields.body.revision,
  savedServiceAddress:fields.body.values?.serviceAddress,
  writes:0,notifications:0,realPhone:false
};
await fs.writeFile(new URL('./production-api.json',import.meta.url),JSON.stringify(result,null,2));
console.log(result);
