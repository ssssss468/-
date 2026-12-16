const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
(async()=>{
 const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
 const r=await fetch(base+'/api/delivery-migrated/debugging/tickets/0e25751b-0f74-4dee-ab37-b9ce727b37b9/assist-debug',{headers,signal:AbortSignal.timeout(30000)});
 assert.equal(r.status,200);const info=await r.json();
 const candidates=info.options.filter(p=>p.name==='苏柳方');assert.equal(candidates.length,1);
 const result={at:new Date().toISOString(),ticketId:'0e25751b-0f74-4dee-ab37-b9ce727b37b9',ticketNo:'SC-202612-063',revision:info.revision,debugStaffId:info.debugStaffId,assistDebugStaffId:info.assistDebugStaffId,recipient:candidates[0]};
 fs.writeFileSync(__dirname+'/before.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
