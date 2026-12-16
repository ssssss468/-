const fs=require('fs'),assert=require('assert');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8').replace(/^\uFEFF/,'')).data;
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(cookie=>cookie.name+'='+cookie.value).join('; '),'x-suda-csrf-token':cookies.find(cookie=>cookie.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
(async()=>{
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const page=await fetch(base+'/delivery/m',{headers,signal:AbortSignal.timeout(20000)}),html=await page.text();assert.equal(page.status,200);
 const assets=[];
 for(const match of html.matchAll(/<script[^>]*src=["']([^"']+\.js)['"]/g)){
  const url=new URL(match[1],base+'/delivery/m');if(!url.pathname.includes(release.commit_id))continue;
  const response=await fetch(url,{headers,signal:AbortSignal.timeout(20000)}),source=await response.text();
  assets.push({path:url.pathname,status:response.status,oldCard:source.includes('提交成功后标记完成，上传附件或暂存不会完成节点。'),emptyHint:source.includes('尚未上传验收附件'),uploadRetained:source.includes('上传验收附件'),earlySaveRetained:source.includes('调试期间可提前上传、暂存验收附件')});
 }
 assert(assets.some(asset=>asset.status===200&&!asset.oldCard&&!asset.emptyHint&&asset.uploadRetained&&asset.earlySaveRetained));
 const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pageStatus:page.status,assets,businessWrites:false};
 fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
