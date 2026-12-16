import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='C:/Users/AZP-G0568/.codex/worktrees/ais-h5-production-cleanup/aiservice-src/.scratch/h5-production-cleanup/';
const release=JSON.parse(await fs.readFile(root+'release.json','utf8')).data;
const before=JSON.parse(await fs.readFile(root+'results/production-before.json','utf8'));
assert.equal(release.status,'finished');
assert.deepEqual(release.error_logs,[]);
const task=await useTaskSpace('h5-production-cleanup');
const page=task.page('p1');
const checks=[];
await page.cdp('Network.enable');
await page.cdp('Network.setCacheDisabled',{cacheDisabled:true});
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
await page.waitForFunction(()=>document.querySelector('iframe[title="交付工单移动端"]')?.contentDocument?.querySelectorAll('.t-card').length>0,undefined,{timeout:45000});
console.log(await page.snapshot());
const home=await page.evaluate(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  return {
    count:d.querySelectorAll('.t-card').length,
    contracts:[...d.querySelectorAll('.t-card .row2 .k')].filter(e=>e.textContent==='合同').length,
    removed:['helloUser','myTasksLink','pcListLink','listTitle','btnRefreshTickets','footNote'].every(id=>!d.getElementById(id)),
    createEnabled:!d.getElementById('cardCreate').disabled,
    scripts:[...document.scripts].map(s=>s.src).filter(Boolean),
  };
});
assert(home.removed&&home.createEnabled&&home.count>0&&home.contracts===0);
assert(home.scripts.some(s=>s.includes(release.commit_id)));
checks.push('正式首页加载真实工单且卡片合同号删除，创建入口保留，资源提交一致');
await page.evaluate(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  d.querySelector('.view-ticket').click();
});
await page.waitForFunction(()=>{
  const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  return d.getElementById('dtBody').querySelectorAll('.dt-row').length>0&&d.getElementById('dtSource').textContent.startsWith('更新于');
},undefined,{timeout:45000});
assert(await page.evaluate(()=>document.querySelector('iframe[title="交付工单移动端"]').contentDocument.getElementById('dtBody').textContent.includes('合同')));
checks.push('真实卡片打开完整详情，合同信息及更新时间保留');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/'+before.sample.id+'?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.innerText.includes('调试执行情况'),undefined,{timeout:45000});
console.log(await page.snapshot());
const work=await page.evaluate(()=>({
  text:document.body.innerText,
  identity:!!document.querySelector('[aria-label="本人任务范围"]'),
  details:!!document.querySelector('.work-summary details'),
}));
assert(!work.identity&&work.details);
assert(work.text.includes('当前为施工环节，调试待施工完成后办理。'));
assert(work.text.includes('查看调试客户评价'));
assert(!work.text.includes('资料节点按填写完整性实时更新'));
checks.push('064调试执行页精简生效，办理限制及新增客户评价入口保留');
for(const width of [320,390]){
  await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
  const metrics=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert(metrics.scroll<=metrics.width+1);
  checks.push('正式任务页'+width+'像素模拟宽度无横向溢出');
}
await page.evaluate(()=>document.querySelector('.work-summary details').open=true);
const labels=await page.evaluate(()=>[...document.querySelectorAll('.work-summary dt')].map(e=>e.textContent));
assert(!labels.includes('工单号')&&!labels.includes('项目名称')&&!labels.includes('服务地址')&&!labels.includes('预期施工开始时间'));
checks.push('展开摘要详情不重复显示上方已有四个字段');
await fs.writeFile(root+'results/production-browser.json',JSON.stringify({
  at:new Date().toISOString(),releaseId:release.release_id,commit:release.commit_id,
  realPhone:false,environment:'Desktop Chromium with mobile viewport and production authentication',
  businessWrites:0,notifications:0,checks,home,
},null,2));
console.log(JSON.stringify({checks,realPhone:false,businessWrites:0},null,2));
