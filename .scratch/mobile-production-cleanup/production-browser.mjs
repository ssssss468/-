import fs from 'node:fs/promises';
const root='C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-production-cleanup/aiservice-src/.scratch/mobile-production-cleanup/';
const release=JSON.parse(await fs.readFile(root+'release.json','utf8')).data;
if(release.status!=='finished'||release.error_logs.length)throw Error('Release not finished cleanly');
const task=await useTaskSpace('mobile-production-release-20261216');
const page=task.page('p1');
await page.cdp('Network.enable');
await page.cdp('Network.setCacheDisabled',{cacheDisabled:true});
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
await page.waitForFunction(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]')?.contentDocument;
  return !!d&&!d.getElementById('helloUser')&&d.querySelectorAll('.t-card').length>0;
},undefined,{timeout:45000});
console.log(await page.snapshot());
const results=[];
const assert=(ok,message)=>{if(!ok)throw Error(message);results.push(message);};
const initial=await page.evaluate(()=>{
  const f=document.querySelector('iframe[title="交付工单移动端"]'),d=f.contentDocument;
  return {
    removed:['helloUser','myTasksLink','pcListLink','listTitle','btnRefreshTickets','footNote'].every(id=>!d.getElementById(id)),
    count:d.querySelectorAll('.t-card').length,
    statusHidden:d.querySelector('#listStatus').hidden,
    retryHidden:d.querySelector('#btnRetryTickets').hidden,
    createEnabled:!d.querySelector('#cardCreate').disabled,
    firstCard:d.querySelector('.t-card').innerText,
    rows:f.contentWindow.sessionTickets.map(t=>({id:t.id,ticketNo:t.ticketNo})),
    scripts:[...document.scripts].map(s=>s.src).filter(Boolean)
  };
});
assert(initial.removed,'正式页面删除全部红框节点及技术页脚');
assert(initial.statusHidden&&initial.retryHidden,'正式成功态隐藏读取信息及重试操作');
assert(initial.createEnabled,'正式管理权限仍可创建');
assert(initial.scripts.some(s=>s.includes(release.commit_id)),'正式页面资源匹配本次release commit');
const api=JSON.parse(await fs.readFile(root+'production-api.json','utf8'));
assert(initial.rows.some(t=>t.id===api.ticketId&&t.ticketNo===api.ticketNo),'页面与正式接口同ID工单可见');
await page.evaluate(id=>{
  const f=document.querySelector('iframe[title="交付工单移动端"]');
  const i=f.contentWindow.sessionTickets.findIndex(t=>t.id===id);
  f.contentDocument.querySelector('.view-ticket[data-idx="'+i+'"]').click();
},api.ticketId);
await page.waitForFunction(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  return d.querySelector('#dtNo').textContent==='SC-202612-065'&&d.querySelector('#dtBody').textContent.includes('广东省佛山市');
},undefined,{timeout:45000});
assert(true,'正式工单065详情重新读取地址成功');
await page.evaluate(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  d.getElementById('dtClose').click();d.getElementById('cardCreate').click();
});
assert(await page.evaluate(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  return d.querySelector('#viewForm').style.display!=='none'&&!!d.querySelector('#fContract')&&!!d.querySelector('#fContactPhone');
}),'正式创建表单入口及主要字段保留，未提交');
await page.evaluate(()=>document.querySelector('iframe[title="交付工单移动端"]').contentDocument.getElementById('btnBack').click());
await page.waitForFunction(()=>document.querySelector('iframe[title="交付工单移动端"]').contentDocument.querySelectorAll('.t-card').length>0,undefined,{timeout:45000});
assert(true,'从创建返回可重新读取正式工单列表');
for(const width of [320,375,390,414]){
  await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  const metrics=await page.evaluate(()=>{
    const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
    return {outer:document.documentElement.scrollWidth,outerWidth:innerWidth,inner:d.documentElement.scrollWidth,innerWidth:d.documentElement.clientWidth};
  });
  assert(metrics.outer<=metrics.outerWidth&&metrics.inner<=metrics.innerWidth,'正式页面'+width+'px模拟宽度无整页横向溢出');
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.waitForFunction(()=>document.querySelector('iframe[title="交付工单移动端"]').contentDocument.getAnimations().every(a=>a.playState==='finished'),undefined,{timeout:5000});
const screenshot=await page.screenshot({path:root+'production-mobile.png'});
await fs.writeFile(root+'production-browser.json',JSON.stringify({
  at:new Date().toISOString(),releaseId:release.release_id,commit:release.commit_id,
  environment:'Desktop Chromium with CDP mobile viewport, formal production APIs and real signed-in identity',
  realPhone:false,passed:results.length,results,initial,screenshot,businessWrites:0,notifications:0
},null,2));
console.log({passed:results.length,results,releaseId:release.release_id,commit:release.commit_id,screenshot,realPhone:false});
