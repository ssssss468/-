const fs=require('fs');const {readSession}=require('../../../scripts/subsystem-history/adapter.cjs');
const root='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const headers=readSession('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json');
async function get(path){const r=await fetch(root+path,{headers,signal:AbortSignal.timeout(120000)});const text=await r.text();return {status:r.status,body:JSON.parse(text)};}
(async()=>{const result=await get('/api/delivery-migrated/subsystem-management/options?search='+encodeURIComponent('测试'));fs.mkdirSync('.scratch/subsystem-create-history/private',{recursive:true});fs.writeFileSync('.scratch/subsystem-create-history/private/production-options.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));})().catch(e=>{console.error(e.message);process.exitCode=1;});
