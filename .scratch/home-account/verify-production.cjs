const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const dir=__dirname,release=JSON.parse(fs.readFileSync(dir+'/release.json','utf8')).data;
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const saved=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
 const headers={cookie:saved.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':saved.find(c=>c.name==='suda-csrf-token')?.value??''};
 const bases=['https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj','https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy'];
 const pages=[];
 for(const base of bases){
  const response=await fetch(base+'/delivery/m/start',{headers,signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200);const html=await response.text(),assets=[];
  for(const match of html.matchAll(/(?:href|src)=["']([^"']+\.(?:css|js)(?:\?[^"']*)?)["']/g)){
   const url=new URL(match[1],base+'/delivery/m/start');
   if(!url.pathname.includes(release.commit_id)&&!url.pathname.includes('/employee-ui/'))continue;
   const file=await fetch(url,{headers,signal:AbortSignal.timeout(30000)}),text=await file.text();
   assets.push({path:url.pathname,status:file.status,kind:url.pathname.endsWith('.js')?'js':'css',
    adminList:url.pathname.endsWith('.js')?text.includes('账号登录')&&text.includes('退出账号'):undefined,
    manageEntry:url.pathname.endsWith('.js')?text.includes('返回当前账号')&&text.includes('signed-out'):undefined});
  }
  assert(assets.some(a=>a.status===200),base+' assets unavailable');
  assert(assets.some(a=>a.status===200&&a.kind==='js'&&a.adminList&&a.manageEntry),base+' assets missing admin UI');
  pages.push({base,pageStatus:response.status,assets});
 }
 const api=[];
 for(const [route,expected] of [
  ['/api/delivery-migrated/mobile-work/context',200],
  ['/api/delivery-migrated/tickets?page=1&pageSize=25',200],
  ['/api/delivery-migrated/tickets/ee99550c-709a-4bbb-9dc8-0adeeda024cb',200],
  ['/api/delivery-migrated/delivery/tickets/ee99550c-709a-4bbb-9dc8-0adeeda024cb/fields',200],
 ]){
  const response=await fetch(bases[0]+route,{headers,signal:AbortSignal.timeout(45000)});
  assert.equal(response.status,expected,route);api.push({route,status:response.status});
  await response.arrayBuffer();
 }
 const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pages,api,productionWrites:0};
 fs.writeFileSync(dir+'/production-resources.json',JSON.stringify(result,null,2));console.log(result);
})().catch(error=>{console.error(error);process.exitCode=1;});
