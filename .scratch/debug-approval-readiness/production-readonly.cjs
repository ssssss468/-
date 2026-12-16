const fs = require('node:fs');
const assert = require('node:assert/strict');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers = {
  cookie: cookies.map(item => item.name+'='+item.value).join('; '),
  'x-suda-csrf-token': cookies.find(item => item.name==='suda-csrf-token')?.value ?? '',
  'content-type': 'application/json',
};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
async function request(path,body) {
  const response=await fetch(base+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(25000)});
  const text=await response.text();
  let data;
  try { data=JSON.parse(text); } catch { data={}; }
  return {status:response.status,data};
}
(async()=>{
  const licenses=await request('/api/delivery-migrated/software-licenses/list',{page:1,page_size:5});
  const work=await request('/api/delivery-migrated/mobile-work');
  assert.equal(work.status,200);
  const list=Array.isArray(work.data)?work.data:work.data.items;
  const debug=(list??[]).filter(item=>item.tasks?.some(task=>task.id==='debugging')).slice(0,3);
  const samples=[];
  for(const item of debug) {
    const response=await request('/api/delivery-migrated/debugging/tickets/'+item.id);
    samples.push({ticketId:item.id,ticketNo:item.ticketNo,status:response.status,currentNode:response.data.currentNode,taskStatus:response.data.status,readiness:response.data.readiness??null});
  }
  const result={
    at:new Date().toISOString(),licenseStatus:licenses.status,
    licenseTotal:licenses.data?.data?.total??licenses.data?.total??null,
    licenseResponseKeys:Object.keys(licenses.data),mobileStatus:work.status,mobileCount:list?.length,
    samples,businessWrites:0,notes:'软件授权list是只读POST查询，无创建/审批/保存/发卡',
  };
  fs.writeFileSync(__dirname+(process.argv.includes('--after')?'/production-after.json':'/production-probe-before.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1});
