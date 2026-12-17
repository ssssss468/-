const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const dir=__dirname,r=JSON.parse(fs.readFileSync(dir+'/hide-login-release.json','utf8')).data;assert.equal(r.status,'finished');assert.deepEqual(r.error_logs,[]);
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; ')};const rows=[];for(const app of ['app_17jva2s4uvj','app_17m3k7g91jy']){
const response=await fetch('https://m9odojouw5.feishuapp.com/app/'+app+'/delivery/m/start',{headers,signal:AbortSignal.timeout(30000)});assert.equal(response.status,200);const html=await response.text();const assets=[];
for(const m of html.matchAll(/src=["']([^"']+\.js(?:\?[^"']*)?)["']/g)){const url=new URL(m[1],'https://m9odojouw5.feishuapp.com');const f=await fetch(url,{headers,signal:AbortSignal.timeout(30000)}),s=await f.text();assets.push({path:url.pathname,status:f.status,logout:s.includes('退出账号'),account:s.includes('账号操作'),signedOut:s.includes('signed-out')});}
assert(assets.some(a=>a.status===200&&a.logout&&a.account&&a.signedOut));rows.push({app,status:response.status,assets});}
fs.writeFileSync(dir+'/hide-login-resources.json',JSON.stringify({release:r.release_id,commit:r.commit_id,rows},null,2));console.log(rows);})().catch(e=>{console.error(e);process.exitCode=1;});
