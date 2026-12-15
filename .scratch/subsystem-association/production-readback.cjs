const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const expected='b4b5b5c7a1765f0dac358fb114b36f88b807bc81';
(async()=>{
 const cookies=JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE,'.pw-browser/aiservice-session.json'),'utf8'));
 const origin='https://m9odojouw5.feishuapp.com',base=origin+'/app/app_17jva2s4uvj';
 const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
 async function read(url){
  const response=await fetch(url,{headers:new URL(url).origin===origin?headers:{},redirect:'manual',signal:AbortSignal.timeout(20000)});
  return {status:response.status,body:await response.text()};
 }
 const pc=await read(base),h5=await read(base+'/delivery/m/home');
 assert.equal(pc.status,200);assert.equal(h5.status,200);
 assert.ok(pc.body.includes('/'+expected+'/'),'PC must load released commit');
 assert.ok(h5.body.includes('/'+expected+'/'),'H5 must load released commit');
 const scripts=[...pc.body.matchAll(/<script[^>]+src=["']([^"']+)/g)]
  .map(m=>new URL(m[1],base+'/').href).filter(url=>url.includes('/assets/index-'));
 let bundle='';
 for(const url of scripts){const r=await read(url);assert.equal(r.status,200);bundle+=r.body;}
 assert.ok(bundle,'Expected deployed main bundle');
 const markers=Object.fromEntries(['subsystem-association','保存关联','base:rec','地图选址','addressSource','运营方/使用方信息'].map(marker=>[marker,bundle.includes(marker)]));
 assert.ok(Object.values(markers).every(Boolean),'Association and previously released map/operator features must coexist');
 const ticketId='403082f3-3968-42bf-9db1-d5d317dc9de2';
 const association=await read(base+'/api/delivery-migrated/delivery/tickets/'+ticketId+'/subsystem-association');
 assert.equal(association.status,200,'New authenticated read endpoint must work');
 const document=JSON.parse(association.body);
 assert.equal(document.ticketId,ticketId);assert.equal(typeof document.canEdit,'boolean');
 assert.ok(Array.isArray(document.selected)&&Array.isArray(document.items));
 const result={at:new Date().toISOString(),release:'7719537589938392070',commit:expected,
  pcStatus:pc.status,h5Status:h5.status,markers,
  association:{status:association.status,canEdit:document.canEdit,lockedReason:document.lockedReason,selected:document.selected.length,candidates:document.items.length},
  businessWrites:false};
 fs.writeFileSync(path.join(__dirname,'production-readback.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
