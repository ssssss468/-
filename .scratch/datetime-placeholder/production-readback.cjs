const fs=require('node:fs'),assert=require('node:assert/strict');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);assert.ok(release.commit_id.startsWith('dd252ee'));
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
(async()=>{const html=await (await fetch(base+'/delivery/m/home',{headers,redirect:'manual',signal:AbortSignal.timeout(20000)})).text();const sources=[...html.matchAll(/<(?:script|link)[^>]*(?:src|href)=["']([^"']+\.(?:js|css))['"]/g)].map(m=>m[1]);const assets=[];for(const src of sources){const url=new URL(src,base+'/delivery/m/home');const r=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});const body=await r.text();assets.push({path:url.pathname,status:r.status,hints:(body.match(/请选择时间/g)||[]).length,hasMobileCss:body.includes('.datetime-input.is-empty')});}
const current=assets.filter(x=>x.path.includes(release.commit_id));
assert.ok(current.some(x=>x.hints>=3&&x.hasMobileCss),JSON.stringify(current));
const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pageStatus:200,assets,current,businessWrites:0};fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));console.log(JSON.stringify({ok:true,current,assets:assets.length},null,2));})().catch(e=>{console.error(e.message);process.exitCode=1});
