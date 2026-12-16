const fs=require('node:fs'),assert=require('node:assert/strict');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8').replace(/^\uFEFF/,'')).data;
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(cookie=>cookie.name+'='+cookie.value).join('; ')};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
(async()=>{
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const response=await fetch(base+'/delivery/m',{headers,signal:AbortSignal.timeout(20000)});
 assert.equal(response.status,200);const html=await response.text(),assets=[];
 for(const match of html.matchAll(/<script[^>]*src=["']([^"']+\.js)['"]/g)){
  const url=new URL(match[1],base+'/delivery/m');if(!url.pathname.includes(release.commit_id))continue;
  const result=await fetch(url,{headers,signal:AbortSignal.timeout(20000)}),source=await result.text();
  assets.push({status:result.status,path:url.pathname,earlyDraft:source.includes('调试期间可提前上传、暂存验收附件'),submitGate:source.includes('canSubmit')});
 }
 assert(assets.some(asset=>asset.status===200&&asset.earlyDraft&&asset.submitGate));
 const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pageStatus:response.status,assets,businessWrites:false};
 fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
