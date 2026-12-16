const fs=require('node:fs'),assert=require('node:assert/strict');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj',host=new URL(base).hostname;
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8')).filter(c=>{const d=(c.domain||host).replace(/^\./,'');return host===d||host.endsWith('.'+d)});
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??'','content-type':'application/json'};
async function request(path,data){const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),redirect:'manual',signal:AbortSignal.timeout(25000)});const body=await r.json(); console.log(JSON.stringify({path,status:r.status,keys:Object.keys(body),dataKeys:body.data&&typeof body.data==="object"?Object.keys(body.data):[]})); return {status:r.status,body};}
(async()=>{const r=await request('/api/delivery-migrated/software-licenses/approval-directory',{kind:'department',query:'部'});console.log(JSON.stringify({status:r.status,items:r.body.items?.length,message:r.body.message,code:r.body.code,error:r.body.error}));})().catch(e=>{console.error(e.message);process.exitCode=1});

