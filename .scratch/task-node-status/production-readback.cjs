const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
(async()=>{const r=await fetch('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/88de5e08-5e27-4576-83a2-360beed46142?category=debugging&task=debugging',{headers,redirect:'manual',signal:AbortSignal.timeout(20000)});assert.equal(r.status,200);const html=await r.text();const sources=[...html.matchAll(/<(?:script|link)[^>]*(?:src|href)=["']([^"']+\.(?:js|css))['"]/g)].map(m=>m[1]);const assets=[];for(const src of sources){const url=new URL(src,r.url);if(!url.pathname.includes('/client/assets/'))continue;const a=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});const body=await a.text();assets.push({path:url.pathname,status:a.status,hasGrid:body.includes('construction-node-grid'),hasNodeStatus:body.includes('node-completion'),hasAcceptanceNode:body.includes('验收资料提交'),hasPreservedCheckin:body.includes('再次到访需重新定位签到。'),hasOldPhotoFlow:body.includes('再次到访需重新出发和拍照签到。')});}
assert.ok(assets.some(a=>a.path.includes('/46af6e127194629388026810555ae905613930b3/')));
assert.ok(assets.some(a=>a.hasGrid&&a.hasNodeStatus&&a.hasAcceptanceNode&&a.hasPreservedCheckin&&!a.hasOldPhotoFlow));
assert.ok(assets.some(a=>a.path.endsWith('.css')&&a.hasGrid));
const result={at:new Date().toISOString(),pageStatus:r.status,assets,readOnly:true,businessWrites:0};fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1});
