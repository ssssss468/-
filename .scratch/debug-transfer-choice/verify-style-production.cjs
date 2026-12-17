const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const release=JSON.parse(fs.readFileSync(__dirname+'/style-release.json','utf8')).data;
assert.equal(release.status,'finished');assert.equal(release.commit_id,'996177d' + release.commit_id.slice(7));assert.deepEqual(release.error_logs,[]);
const saved=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:saved.map(c=>c.name+'='+c.value).join('; ')};
const results=[];
for(const id of ['app_17jva2s4uvj','app_17m3k7g91jy']){
 const base='https://m9odojouw5.feishuapp.com/app/'+id;
 const response=await fetch(base+'/delivery/m/start',{headers,signal:AbortSignal.timeout(30000)});assert.equal(response.status,200);
 const html=await response.text();let found=false;const assets=[];
 for(const match of html.matchAll(/(?:href|src)=["']([^"']+\.js(?:\?[^"']*)?)["']/g)){
  const url=new URL(match[1],base+'/delivery/m/start');if(!url.pathname.includes(release.commit_id)&&!url.pathname.includes('/employee-ui/'))continue;
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(30000)});const body=await r.text();const matched=['debug-transfer-choice','is-selected','交由施工组安排服务商'].every(s=>body.includes(s));
  assets.push({path:url.pathname,status:r.status,matched});if(r.status===200&&matched)found=true;
 }
 assert(found,id+' missing current transfer UI');results.push({id,status:response.status,assets});
}
fs.writeFileSync(__dirname+'/style-production.json',JSON.stringify({release:release.release_id,commit:release.commit_id,results,productionBusinessWrites:0,productionNotifications:0},null,2));console.log(JSON.stringify(results));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
