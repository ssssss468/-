import fs from 'node:fs/promises';
const directory='C:/Users/AZP-G0568/.codex/worktrees/ais-construction-cross-day/aiservice-src/.scratch/construction-cross-day-save';
const record=JSON.parse(await fs.readFile(directory+'/production-after.json','utf8'));
if(!record.hasSignIn||record.submitted)throw Error('本次只读浏览须使用未提交且已签到的工单，避免自动签到或二维码写入');
const task=await createTaskSpace('construction cross day save');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto(record.page);
await page.waitForFunction(()=>!!document.querySelector('[aria-label="施工暂存历史"]'),undefined,{timeout:25000});
const result=await page.evaluate(()=>{
  const history=document.querySelector('[aria-label="施工暂存历史"]');
  const panel=history.closest('section[aria-label]')?.parentElement;
  return {hasHistory:true,continuesNextDay:history.innerText.includes('暂存后可次日继续填写'),
    noInventedOldSaves:history.innerText.includes('暂无逐次暂存记录'),
    currentView:document.querySelector('nav[aria-label="施工服务进度"] [aria-current="step"] .node-label')?.textContent,
    inputTypes:[...document.querySelectorAll('input,textarea')].map(input=>input.type),
    hasSavedLegacyDetails:history.innerText.includes('当前已保存草稿中的旧字段'),
    overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
});
if(!result.continuesNextDay||!result.noInventedOldSaves||result.overflow)throw Error('生产页面回验失败');
await page.evaluate(()=>document.querySelector('[aria-label="施工暂存历史"]').scrollIntoView({block:'start'}));
await page.screenshot({path:directory+'/production-history.png'});
await fs.writeFile(directory+'/production-dom.json',JSON.stringify({at:new Date().toISOString(),ticketNo:record.ticketNo,...result,businessWrites:0},null,2));
console.log(JSON.stringify(result));
