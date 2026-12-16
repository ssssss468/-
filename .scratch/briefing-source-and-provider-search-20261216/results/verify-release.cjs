const fs=require('node:fs'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
(async()=>{
 const release=JSON.parse(execFileSync(cli,['apps','+release-get','--app-id','app_17jva2s4uvj','--as','user','--release-id',process.argv[2]],{encoding:'utf8',windowsHide:true})).data;
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const intended=execFileSync('git',['rev-parse','f73c090'],{encoding:'utf8'}).trim();
 execFileSync('git',['merge-base','--is-ancestor',intended,release.commit_id]);
 const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
 const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
 const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj',ticket='9f31c945-27e0-4de1-830e-d783c2b7fd72';
 const request=async suffix=>{const r=await fetch(base+'/api/delivery-migrated/provider-assignment/'+ticket+suffix,{headers,signal:AbortSignal.timeout(45000)});const body=await r.json();assert.equal(r.status,200,JSON.stringify(body));return body;};
 const construction=await request('/project-lists?purpose=construction'),debugging=await request('/project-lists?purpose=debugging');
 assert.equal(construction.items.length,4);assert.equal(debugging.items.length,0);
 const all=await request('/providers');assert(all.items.length>0);
 const chosen=all.items[0],keyword=chosen.name.slice(0,2);
 const searched=await request('/providers?keyword='+encodeURIComponent(keyword));
 assert(searched.items.some(p=>p.id===chosen.id));assert(searched.items.every(p=>p.name.toLocaleLowerCase().includes(keyword.toLocaleLowerCase())));
 const staff=await request('/provider-staff?providerId='+chosen.id);
 let staffSearch=null;if(staff.items.length){const person=staff.items[0],key=person.name.slice(0,1);const result=await request('/provider-staff?providerId='+chosen.id+'&keyword='+encodeURIComponent(key));assert(result.items.some(p=>p.id===person.id));assert(result.items.every(p=>p.name.includes(key)));staffSearch={matched:true,count:result.items.length};}
 const page=await fetch(base+'/delivery/provider-assignment/'+ticket,{headers,signal:AbortSignal.timeout(30000)});const html=await page.text();assert.equal(page.status,200);assert(html.includes(release.commit_id));
 const asset=html.match(/(?:src|href)="([^\"]*assets\/index-[^\"]+\.js[^\"]*)"/);assert(asset,'index asset');
 const assetResponse=await fetch(new URL(asset[1],base+'/'),{headers,signal:AbortSignal.timeout(45000)});const js=await assetResponse.text();assert.equal(assetResponse.status,200);assert(js.includes('输入服务商名称搜索'));
 const result={at:new Date().toISOString(),release,constructionCount:construction.items.length,debuggingCount:debugging.items.length,providerSearch:{keyword,matched:true,count:searched.items.length},staffSearch,pageStatus:page.status,assetStatus:assetResponse.status,commitMatched:true,productionWrites:0,notificationsSent:0};
 fs.writeFileSync(__dirname+'/production.json',JSON.stringify(result,null,2));fs.writeFileSync(__dirname+'/release.json',JSON.stringify({ok:true,data:release},null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});

