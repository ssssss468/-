const fs=require('node:fs');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const paths=['/delivery/m/home','/client/public/mobile-delivery-home.html','/mobile-delivery-home.html','/delivery/m/mobile-delivery-home.html'];
(async()=>{const results=[];for(const path of paths){const r=await fetch(base+path,{headers,redirect:'manual',signal:AbortSignal.timeout(20000)});const body=await r.text();results.push({path,status:r.status,location:r.headers.get('location'),contentType:r.headers.get('content-type'),length:body.length,hints:(body.match(/请选择时间/g)||[]).length,hasCss:body.includes('.datetime-input.is-empty'),start:body.slice(0,120)});}
console.log(JSON.stringify(results,null,2));fs.writeFileSync(__dirname+'/production-probe.json',JSON.stringify({at:new Date().toISOString(),results,businessWrites:0},null,2));})().catch(e=>{console.error(e.message);process.exitCode=1});
