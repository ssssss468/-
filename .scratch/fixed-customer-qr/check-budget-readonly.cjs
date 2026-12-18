const fs=require('node:fs');
(async()=>{
const origin='https://m9odojouw5.feishuapp.com';
const raw=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const cookies=(Array.isArray(raw)?raw:raw.cookies).filter(c=>new URL(origin).hostname.endsWith(c.domain.replace(/^\./,'')));
const csrf=cookies.find(c=>c.name==='suda-csrf-token')?.value;
const r=await fetch(origin+'/app/app_17jva2s4uvj/api/delivery-migrated/construction/tickets/0e25751b-0f74-4dee-ab37-b9ce727b37b9',{headers:{cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':csrf},redirect:'manual',signal:AbortSignal.timeout(20000)});
let v;try{v=await r.json();}catch{console.log(JSON.stringify({http:r.status,json:false}));return;}
const body=v.data??v;
console.log(JSON.stringify({http:r.status,code:v.code,requirementsReady:body.requirementsReady,budgetError:body.budgetError,budgetRows:body.budgetItems?.length}));
})().catch(e=>{console.log(JSON.stringify({error:e.name}));process.exitCode=1;});
