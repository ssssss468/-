const fs=require('node:fs'),crypto=require('node:crypto');
const saved=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:saved.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':saved.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
async function get(route){
 const r=await fetch(base+route,{headers,signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error(route+' HTTP '+r.status);
 return r.json();
}
(async()=>{
 const context=await get('/api/delivery-migrated/mobile-work/context');
 const all=await get('/api/delivery-migrated/tickets?page=1&pageSize=25');
 const own=await get('/api/delivery-migrated/mobile-work');
 if(!context.canManage)throw Error('Current account is not administrator');
 if(!Array.isArray(all.items)||!Array.isArray(own))throw Error('Unexpected response');
 const sample=all.items.find(t=>!own.some(w=>w.id===t.id))||all.items[0];
 const ticket=await get('/api/delivery-migrated/tickets/'+sample.id);
 const fields=ticket.ticketType==='delivery'?await get('/api/delivery-migrated/delivery/tickets/'+sample.id+'/fields'):null;
 const result={at:new Date().toISOString(),canManage:context.canManage,allTotal:all.total,allPage:all.items.length,ownTotal:own.length,unassignedSample:!own.some(w=>w.id===sample.id),sample:{id:ticket.id,ticketNo:ticket.ticketNo,status:ticket.status,type:ticket.ticketType,revision:fields?.revision,hash:crypto.createHash('sha256').update(JSON.stringify(fields||ticket)).digest('hex')},productionWrites:0};
 fs.writeFileSync(__dirname+'/results/production-'+(process.argv[2]||'before')+'.json',JSON.stringify(result,null,2));console.log(result);
})().catch(e=>{console.error(e.message);process.exitCode=1;});
