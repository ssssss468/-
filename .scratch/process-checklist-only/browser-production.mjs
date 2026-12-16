import fs from 'node:fs/promises';
const task=await useTaskSpace('process-checklist-only'),page=task.page('p1');
const directory='C:/Users/AZP-G0568/.codex/worktrees/ais-process-checklist/aiservice-src/.scratch/process-checklist-only';
const before=JSON.parse(await fs.readFile(directory+'/production-before.json','utf8'));
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await page.goto('https://m9odojouw5.feishuapp.com'+before.page);
await page.waitForFunction(()=>!!document.querySelector('nav[aria-label="施工服务进度"]'),undefined,{timeout:25000});
await page.evaluate(()=>[...document.querySelectorAll('nav[aria-label="施工服务进度"] button')]
  .find(button=>button.querySelector('.node-label')?.textContent==='施工过程影像').click());
await page.waitForFunction(()=>document.querySelector('nav[aria-label="施工服务进度"] [aria-current="step"] .node-label')?.textContent==='施工过程影像');
const result=await page.evaluate(()=>{
  const panel=document.querySelector('nav[aria-label="施工服务进度"]').closest('section');
  return {processSelected:true,hasFixedInputs:/隐蔽工程随工记录表|增加记录|完成比例|当日进度说明|进度更新/.test(panel.innerText),
    emptyProcessMessage:panel.innerText.includes('施工清单没有需要拍照的过程项目'),
    inputs:[...panel.querySelectorAll('input,textarea')].map(input=>({type:input.type,label:input.getAttribute('aria-label')}))};
});
if(result.hasFixedInputs||!result.emptyProcessMessage||result.inputs.length)throw Error('生产过程页面仍有固定填写内容');
await page.screenshot({path:directory+'/production-process.png'});
await fs.writeFile(directory+'/production-dom.json',JSON.stringify({at:new Date().toISOString(),ticketNo:before.ticketNo,...result,businessWrites:0},null,2));
console.log(JSON.stringify(result));
