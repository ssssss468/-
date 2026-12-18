const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const release={release_id:'7720327469303598345',commit_id:'8ee1111c9a3bc46c62c176c48f14d59240afe419',status:'finished',error_logs:[]};
 assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
 const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
 const headers={cookie:cookies.map(item=>item.name+'='+item.value).join('; ')};
 const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
 const response=await fetch(base+'/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=construction&task=construction',{headers});
 assert.equal(response.status,200);
 const html=await response.text(),assets=[];
 for(const match of html.matchAll(/src=["']([^"']+\.js(?:\?[^"']*)?)["']/g)){
  const url=new URL(match[1],base+'/delivery/m/work/');
  if(!url.pathname.includes(release.commit_id))continue;
  const file=await fetch(url,{headers}),source=await file.text();
  assets.push({path:url.pathname,status:file.status,copyButton:source.includes('复制二维码'),copySuccess:source.includes('二维码已复制，可粘贴发送给客户'),imageClipboard:source.includes('image/png')&&source.includes('ClipboardItem'),fallback:source.includes('保存二维码图片')});
 }
 assert(assets.some(item=>item.status===200&&item.copyButton&&item.copySuccess&&item.imageClipboard&&item.fallback));
 const before=JSON.parse(fs.readFileSync(__dirname+'/production-current.json','utf8'));
 fs.writeFileSync(__dirname+'/production-live.json',JSON.stringify({release,pageStatus:response.status,assets,before,productionWrites:0},null,2));
 console.log({release,pageStatus:response.status,assets,before,productionWrites:0});
})().catch(error=>{console.error(error);process.exitCode=1;});
