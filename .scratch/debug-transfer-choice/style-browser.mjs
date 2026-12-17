import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-debug-transfer-choice/aiservice-src/.scratch/debug-transfer-choice';
const task=await createTaskSpace('debug-transfer-style'),page=task.page('p1');await page.goto('http://127.0.0.1:5317/');await page.waitForFunction(()=>document.querySelectorAll('input[type=radio]').length===2);
const results=[];
for(const width of [320,390,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
 for(const selected of [0,1]){
  await page.evaluate(i=>document.querySelectorAll('input[type=radio]')[i].click(),selected);
  const row=await page.evaluate(()=>{const dialog=document.querySelector('[role=dialog]'),title=dialog.querySelector('h2');const box=dialog.getBoundingClientRect();return {width:innerWidth,dialogWidth:box.width,left:box.left,right:box.right,font:getComputedStyle(title).fontSize,choices:[...dialog.querySelectorAll('.debug-transfer-choice')].map(n=>({height:n.getBoundingClientRect().height,width:n.getBoundingClientRect().width,selected:n.classList.contains('is-selected')})),overflow:document.documentElement.scrollWidth>innerWidth,hasSelect:!!dialog.querySelector('[aria-label="新的内部调试服务商"]')};});
  assert(!row.overflow&&row.left>=0&&row.right<=width);assert.equal(row.font,'20px');assert(row.choices.every(c=>c.height>=44));assert.equal(row.hasSelect,selected===0);results.push({...row,selected});
  if(selected===1)await page.screenshot({path:dir+'/style-'+width+'.png'});
 }
}
await fs.writeFile(dir+'/style-browser.json',JSON.stringify(results,null,2));console.log(results);
