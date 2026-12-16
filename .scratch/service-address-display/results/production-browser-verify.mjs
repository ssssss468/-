import fs from 'node:fs/promises';
const task=await useTaskSpace('service-address-display');
const page=task.page('p1');
await page.reload();
await page.waitForFunction(()=>!!document.querySelector('[data-delivery-readonly-fields]'));
const result=await page.evaluate(()=>({
  url:location.href,
  fields:[...document.querySelectorAll('[data-detail-field]')].map(n=>[n.dataset.detailField,n.querySelector('dd').innerText]),
  scripts:[...document.scripts].map(s=>s.src).filter(s=>s.includes('/client/assets/')),
}));
const address=result.fields.filter(([k])=>k==='服务地址');
if(address.length!==1||!address[0][1].includes('阿里巴巴大厦'))throw Error('address mismatch');
if(result.fields.some(([k])=>['省','市','区','详细地址','经纬度'].includes(k)))throw Error('duplicate region fields');
if(!result.scripts.some(s=>s.includes('/85d2f51598e54af9371bd865b06de2b21e6afcae/')))throw Error('unexpected production version');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-service-address-release/aiservice-src/.scratch/service-address-display/results/production-dom.json',JSON.stringify({at:new Date().toISOString(),...result,writes:0},null,2));
console.log({productionAddress:address[0][1],oneAddress:true,noRegionRows:true,releaseResourcesMatch:true,writes:0});
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
console.log({onlineBaselineUrl:await page.url(),body:(await page.evaluate(()=>document.body.innerText)).slice(0,450)});
