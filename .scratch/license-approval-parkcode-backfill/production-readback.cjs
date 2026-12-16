const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??'','content-type':'application/json'};
const origin='https://m9odojouw5.feishuapp.com';
const base=origin+'/app/app_17jva2s4uvj';
async function request(path,body){
 const r=await fetch(new URL(path,base),{method:body?'POST':'GET',headers,...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(30000)});
 assert.ok(r.status===200||(!!body&&r.status===201),path+' HTTP '+r.status);
 return r;
}
(async()=>{
 const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const html=await(await request(base+'/delivery/licenses')).text();
 const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(m=>m[1]).filter(s=>s.includes('/client/assets/')&&!s.includes('polyfills'));
 assert(scripts.some(s=>s.includes('/'+release.commit_id+'/')));
 const assets=[];
 for(const src of scripts){
  const js=await(await request(new URL(src,origin))).text();
  assets.push({path:src,hasBackfill:js.includes('重试回填')&&js.includes('提交时车场编码'),hasSharedCodes:js.includes('正式ParkCode')});
 }
 assert(assets.some(a=>a.hasBackfill&&a.hasSharedCodes));
 const list=await(await request(base+'/api/delivery-migrated/software-licenses/list',{page:1,page_size:5})).json();
 assert.equal(list.code,0);assert(Array.isArray(list.data.items));
 const works=await(await request(base+'/api/delivery-migrated/mobile-work')).json();
 assert(Array.isArray(works));
 const selected=works.find(w=>w.ticketNo==='SC-202612-064')??works.find(w=>w.ticketNo==='SC-202612-063')??works[0];
 assert(selected);
 const work=await(await request(base+'/api/delivery-migrated/mobile-work/'+selected.id)).json();
 const doc=await(await request(base+'/api/delivery-migrated/delivery/tickets/'+selected.id+'/fields')).json();
 assert(Array.isArray(work.info.subsystems)&&Array.isArray(work.info.subsystemDetails));
 assert.deepEqual(work.info.subsystems,doc.subsystems.map(s=>s.name));
 assert.deepEqual(work.info.subsystemDetails.map(({id,name,parkcode})=>({id,name,parkcode})),doc.subsystems.map(({id,name,parkcode})=>({id,name,parkcode})));
 const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pageStatus:200,assets,applications:list.data.total,ticketNo:selected.ticketNo,ticketId:selected.id,formalSubsystems:doc.subsystems.length,pcMobileSameSource:true,businessWrites:0,approvalInstancesCreated:0,productionApprovedWriteTested:false};
 fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
