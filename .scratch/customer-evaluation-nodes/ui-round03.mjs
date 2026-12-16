import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const task=await useTaskSpace('customer-evaluation-dom'),page=task.page('p1'),results=[];
for(const width of [390,1280]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
 for(const scene of ['construction','debugging','construction-customer']){
  await page.goto('http://127.0.0.1:5379?scene='+scene+'&requirement=offline_ours&ready&view='+width);
  await page.waitForFunction(()=>document.querySelector('nav button')||document.querySelector('h1'),undefined,{timeout:10000});
  const r=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,node:[...document.querySelectorAll('button')].filter(b=>b.textContent.includes('客户评价')).map(b=>({text:b.textContent,x:b.getBoundingClientRect().x,right:b.getBoundingClientRect().right}))}));
  assert.equal(r.overflow,false,scene+' '+width+' 横向溢出');
  if(scene==='construction')assert.ok(r.node.some(b=>b.x>=0&&b.right<=width));
  if(scene==='debugging')assert.ok(r.node.some(b=>b.text.includes('查看调试客户评价')&&b.x>=0&&b.right<=width));
  results.push({scene,width,...r});
 }
}
await page.cdp('Emulation.clearDeviceMetricsOverride');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/ui-width.json',JSON.stringify(results,null,2));console.log(JSON.stringify({passed:results.length}));
