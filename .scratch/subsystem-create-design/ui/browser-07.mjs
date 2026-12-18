import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src/.scratch/subsystem-create-design/ui';
const task=await useTaskSpace('subsystem-create-development-20261216');
const page=task.page('p1');
const cases=[
  {category:0,system:'停车收费系统',include:['现场全景图','设备正面照','夜间车牌识别图'],exclude:['地磁管理器','人行通道闸']},
  {category:1,system:'车位引导系统',include:['服务器','探测器','引导屏'],exclude:['夜间车牌识别图','人行通道闸']},
  {category:2,system:'路边停车系统',include:['地磁管理器','地磁探测器','诱导屏'],exclude:['夜间车牌识别图','人行通道闸']},
  {category:3,system:'人行门禁系统',include:['人行通道闸','门禁控制器','门禁刷卡器'],exclude:['夜间车牌识别图','地磁管理器']},
];
const results=[];
for(const item of cases){
  await page.goto('http://127.0.0.1:5296/debug?category='+item.category);
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(node=>node.textContent.includes('设备调试')),undefined,{timeout:20000});
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent.includes('设备调试')).click());
  await page.waitForFunction(expected=>document.body.innerText.includes(expected),item.include[0]);
  const result=await page.evaluate(item=>{
    const text=document.body.innerText;
    return {system:item.system,category:item.category,includes:item.include.map(value=>({value,pass:text.includes(value)})),
      excludes:item.exclude.map(value=>({value,pass:!text.includes(value)})),
      missingSolutionWarning:text.includes('解决方案标签（执行分类）'),text};
  },item);
  if(result.includes.some(check=>!check.pass)||result.excludes.some(check=>!check.pass)||result.missingSolutionWarning)throw Error('Template UI mismatch '+item.system);
  results.push(result);
}
await fs.writeFile(dir+'/browser-templates.json',JSON.stringify({at:new Date().toISOString(),results,checks:{fourActualPanels:true,correctRequirements:true,noSolutionBlocking:true},productionWrites:0},null,2));
console.log(results.map(result=>({system:result.system,requirements:result.includes,wrongRequirementsExcluded:true,solutionNotRequired:!result.missingSolutionWarning})));
