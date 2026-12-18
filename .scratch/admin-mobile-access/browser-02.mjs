import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task=await useTaskSpace('admin-mobile-access'),page=task.page('p1'),origin='http://127.0.0.1:5408';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-admin-mobile/aiservice-src/.scratch/admin-mobile-access/results';
const checks=[];
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
async function change(selector,value){
 await page.evaluate(({selector,value})=>{
  const field=document.querySelector(selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
  field.dispatchEvent(new Event('input',{bubbles:true}));
 },{selector,value});
}
async function button(text){
 await page.evaluate(text=>[...document.querySelectorAll('button')].find(b=>b.textContent===text).click(),text);
}
await change('input[name=parkingContact]','管理员改后的联系人');
await button('保存工单信息');
await page.waitForFunction(()=>document.body.textContent.includes('交付工单字段已保存'));
let state=await(await fetch(origin+'/qa/state')).json();
assert.equal(state.writes.length,1);
assert.equal(state.docs[state.tickets[0].id].revision,2);
assert.equal(state.docs[state.tickets[0].id].values.parkingContact,'管理员改后的联系人');
await page.reload();
await page.waitForFunction(()=>document.body.textContent.includes('管理员改后的联系人'));
checks.push('真实交付编辑器PUT保存，版本递增，刷新保留修改');
for(const number of [4,5]){
 await page.goto(origin+'/delivery/m/work/11111111-1111-4111-8111-'+String(number).padStart(12,'0')+'?edit=1');
 await page.waitForFunction(()=>!!document.querySelector('input[name=parkingContact]'));
 await change('input[name=parkingContact]','终态管理员编辑'+number);
 await button('保存工单信息');
 await page.waitForFunction(()=>!document.querySelector('input[name=parkingContact]'));
}
checks.push('已完成和取消工单同样可打开并使用编辑器保存');
for(const number of [2,3]){
 await page.goto(origin+'/delivery/m/work/11111111-1111-4111-8111-'+String(number).padStart(12,'0')+'?edit=1');
 await page.waitForFunction(()=>!!document.querySelector('[role=dialog] input'));
 console.log(await page.snapshot());
 await page.evaluate(number=>{
  const field=document.querySelector('[role=dialog] input');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'管理员编辑其他类型'+number);
  field.dispatchEvent(new Event('input',{bubbles:true}));
 },number);
 console.log(await page.evaluate(()=>[...document.querySelectorAll('[role=dialog] button')].map(b=>b.textContent)));
 await page.evaluate(()=>document.querySelector('[role=dialog] button[type=submit]').click());
 await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 await page.reload();
 await page.waitForFunction(number=>document.body.textContent.includes('管理员编辑其他类型'+number),number);
}
checks.push('勘察与售后使用真实通用编辑器保存并刷新回读');
await page.goto(origin+'/delivery/m?adminKeyword=SC-TEST-31');
await page.waitForFunction(()=>document.querySelectorAll('article').length===1);
assert((await page.evaluate(()=>document.querySelector('article').textContent)).includes('SC-TEST-31'));
checks.push('关键字通过服务端筛选命中其他页的工单');
for(const width of [320,390,430,1280]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width<500});
 for(const route of ['/delivery/m','/delivery/m/work/11111111-1111-4111-8111-000000000001?edit=1']){
  await page.goto(origin+route);
  await page.waitForFunction(()=>!!document.querySelector('article')||!!document.querySelector('input[name=parkingContact]'));
  const metric=await page.evaluate(()=>({inner:innerWidth,body:document.body.scrollWidth,main:document.querySelector('main').clientWidth,scroll:document.querySelector('main').scrollWidth}));
  assert(metric.body<=width+1,JSON.stringify({width,route,metric}));
  assert(metric.scroll<=metric.main+1,JSON.stringify({width,route,metric}));
 }
 checks.push(width+'宽度列表与编辑页无横向溢出');
}
await page.goto(origin+'/delivery/m');
await page.waitForFunction(()=>document.querySelectorAll('article').length===25);
await fetch(origin+'/qa/role?value=member');
await page.evaluate(()=>window.qaRefresh());
await page.waitForFunction(()=>!document.body.textContent.includes('全部工单')&&document.body.textContent.includes('我的工单'));
assert.equal(await page.evaluate(()=>document.querySelectorAll('article').length),0);
assert.equal((await fetch(origin+'/api/delivery-migrated/tickets')).status,403);
assert.equal((await fetch(origin+'/api/delivery-migrated/delivery/tickets/11111111-1111-4111-8111-000000000001/fields',{method:'PUT',headers:{'content-type':'application/json'},body:'{}'})).status,403);
checks.push('撤销管理员后列表立即清空，强行访问管理读取与保存均403');
await page.goto(origin+'/delivery/m/start');
await page.waitForFunction(()=>document.body.textContent.includes('我的工单'));
assert(!(await page.evaluate(()=>document.body.textContent)).includes('全部工单'));
await fetch(origin+'/qa/role?value=admin');
await page.goto(origin+'/delivery/m/work/11111111-1111-4111-8111-000000000001?task=construction&category=construction');
await page.waitForFunction(()=>document.body.textContent.includes('返回我的工单')&&document.body.textContent.includes('SC-OWN'));
checks.push('管理员原施工执行卡继续读取本人任务接口');
state=await(await fetch(origin+'/qa/state')).json();
await fs.writeFile(dir+'/browser-02.json',JSON.stringify({checks,writes:state.writes.map(w=>({id:w.id,method:w.method})),traffic:state.traffic},null,2));
console.log(checks);
