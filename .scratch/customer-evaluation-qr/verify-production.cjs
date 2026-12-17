const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const dir=__dirname,r=JSON.parse(fs.readFileSync(dir+'/release.json','utf8')).data;
assert.equal(r.status,'finished');assert.deepEqual(r.error_logs,[]);
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const response=await fetch(base+'/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=construction&task=construction',{headers,signal:AbortSignal.timeout(30000)});
assert.equal(response.status,200);const html=await response.text(),assets=[];
for(const m of html.matchAll(/(?:href|src)=["']([^"']+\.(?:css|js)(?:\?[^"']*)?)["']/g)){
const url=new URL(m[1],base+'/delivery/m/work/9f31c945-27e0-4de1-830e-d783c2b7fd72?category=construction&task=construction');if(!url.pathname.includes(r.commit_id))continue;
const f=await fetch(url,{headers,signal:AbortSignal.timeout(30000)}),s=await f.text();
assets.push({path:url.pathname,status:f.status,kind:url.pathname.endsWith('.js')?'js':'css',copyButton:s.includes('复制二维码'),copySuccess:s.includes('二维码已复制，可粘贴发送给客户'),imageClipboard:s.includes('image/png')&&s.includes('ClipboardItem'),fallback:s.includes('保存二维码图片')});
}
assert(assets.some(a=>a.status===200&&a.kind==='js'&&a.copyButton&&a.copySuccess&&a.imageClipboard&&a.fallback));
fs.writeFileSync(dir+'/production-resources.json',JSON.stringify({at:new Date().toISOString(),release:r.release_id,commit:r.commit_id,pageStatus:response.status,assets,productionWrites:0},null,2));console.log({release:r.release_id,pageStatus:response.status,assets});
})().catch(e=>{console.error(e);process.exitCode=1;});
