const fs=require('node:fs');
const saved=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:saved.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':saved.find(c=>c.name==='suda-csrf-token')?.value??''};
(async()=>{
 for(const base of ['https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj','https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy']){
  const response=await fetch(base+'/delivery/m/start',{headers,signal:AbortSignal.timeout(30000)});
  const html=await response.text();
  console.log(base,response.status,html.length);
  console.log([...html.matchAll(/(?:href|src)=["']([^"']+)["']/g)].map(m=>m[1]).slice(0,30));
  console.log(html.slice(0,1000));
 }
})().catch(console.error);
