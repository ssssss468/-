import fs from 'node:fs/promises';
const existing=(await listTaskSpaces()).find(space=>space.name==='debug-required-verification');
const task=existing?await useTaskSpace('debug-required-verification'):await createTaskSpace('debug-required-verification');
const page=task.page('p1');
const base='http://127.0.0.1:5267';
const result=[];
const check=(value,message)=>{if(!value)throw Error(message);};
const click=async text=>page.evaluate(text=>{
  const button=[...document.querySelectorAll('button')].find(node=>node.textContent.trim()===text);
  if(!button||button.disabled)throw Error('按钮不可用 '+text);
  button.click();
},text);
const go=async label=>page.evaluate(label=>{
  const button=[...document.querySelectorAll('nav[aria-label^="服务进度"] button')]
    .find(node=>node.querySelector('.node-label')?.textContent===label);
  if(!button||button.disabled)throw Error('节点不可用 '+label);
  button.click();
},label);
async function reset(options){
  await page.goto(base);
  await page.fetch('/api/fixture/reset',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(options)});
  await page.reload();
  await page.waitForFunction(()=>document.body.innerText.includes('调试执行情况')||document.body.innerText.includes('无需调试'));
}
const state=async()=>JSON.parse((await page.fetch('/api/fixture/state')).body);
const fixturePath='C:/Users/AZP-G0568/.codex/worktrees/ais-debug-required/aiservice-src/.scratch/debug-required';
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
for(const mode of ['onsite','remote']){
  await reset({mode,signed:false});
  const nav=await page.evaluate(()=>[...document.querySelectorAll('nav[aria-label^="服务进度"] button')].map(button=>button.textContent));
  check(nav.length===7,'需调试应有7节点 '+mode);
  check(nav.some(text=>text.includes('签到'))&&nav.some(text=>text.includes('回程打卡')),'需调试缺现场节点 '+mode);
  await page.evaluate(()=>document.querySelector('details[data-testid="provider"]').open=true);
  await page.evaluate(()=>document.querySelector('details[data-testid="work"]').open=true);
  check(!await page.evaluate(()=>/线上调试|线下调试|远程调试|上门调试/.test(document.body.innerText)),'旧模式标签残留');
  check(await page.evaluate(()=>[...document.querySelectorAll('dt')].filter(node=>node.textContent==='调试要求').every(node=>node.nextElementSibling.textContent==='需调试')),'整单要求未合并');
  await go('现场核查');
  check(await page.evaluate(()=>[...document.querySelectorAll('select')].every(select=>select.disabled)),'未签到仍可填写 '+mode);
  check(!await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='暂存签退')),'未签到暴露签退');
  await click('提交调试回单');
  await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
  check((await state()).snapshots===0,'缺项回单产生写入');
  result.push({mode,sevenNodes:true,unifiedLabels:true,unSignedLocked:true,missingSubmitDidNotWrite:true});
}
await reset({mode:'remote',signed:true});
await page.evaluate(()=>{
  for(const [index,value] of [[0,'一致'],[1,'合格']]){
    const select=document.querySelectorAll('select')[index];
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,value);
    select.dispatchEvent(new Event('change',{bubbles:true}));
  }
});
await click('保存进度');
await page.waitForFunction(async()=>{const data=await(await fetch('/api/fixture/state')).json();return data.state.draft.values.equipmentConsistent==='一致';});
await page.reload();
await page.waitForFunction(()=>[...document.querySelectorAll('select')].some(select=>select.value==='一致'));
await page.fetch('/api/fixture/fail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'save'})});
await click('暂存签退');
await page.waitForFunction(()=>document.body.innerText.includes('隔离注入失败'));
check(!await page.evaluate(()=>!!document.querySelector('[role="dialog"]')),'保存失败误弹签退');
await click('暂存签退');
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
await click('取消，继续填写');
check(!(await state()).state.visits[0].outAt,'取消误签退');
await click('暂存签退');
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
await page.setInputFiles('input[aria-label="签退照片"]',[fixturePath+'/isolated-attachment.png']);
check(!(await state()).state.visits[0].outAt,'选照片自动签退');
await page.fetch('/api/fixture/fail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'temporary'})});
await click('签退');
await page.waitForFunction(()=>document.querySelector('[role="dialog"] [role="alert"]')?.textContent.includes('失败'));
check(!(await state()).state.visits[0].outAt,'失败误签退');
await click('签退');
await page.waitForFunction(async()=>!!(await(await fetch('/api/fixture/state')).json()).state.visits[0].outAt);
await page.reload();
await page.waitForFunction(()=>document.body.innerText.includes('第 2 次到访'));
const saved=await state();
check(saved.state.draft.values.equipmentConsistent==='一致','签退重开丢草稿');
check(saved.fields.debugMode==='onsite'&&saved.rawMode==='remote','旧值兼容未规范读取');
check(!await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='暂存签退')),'签退后可重复签退');
result.push({legacyRemoteSigned:true,saveReload:true,saveFailureKeptVisit:true,cancelKeptVisit:true,
  photoSelectionDoesNotCheckout:true,checkoutFailureRetry:true,reopenLockedAndDraftRetained:true,realLocationNotSimulated:true});
await page.screenshot({path:fixturePath+'/browser-legacy-reopen.png'});
await reset({mode:'remote',submitted:true,signed:false});
const submitted=await state();
check(submitted.state.customerToken==='existing-fixed-token'&&submitted.state.customerAt,'历史二维码/确认丢失');
check(!await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>['保存进度','暂存签退','点击签到'].includes(button.textContent.trim()))),'历史已提交单出现办理');
check(submitted.state.visits.length===0,'旧提交单补造签到');
result.push({legacySubmittedPreserved:true,fixedQrPreserved:true,noInventedArrival:true});
await reset({mode:'none',signed:false});
check(!await page.evaluate(()=>!!document.querySelector('nav[aria-label^="服务进度"]')),'无需调试仍展示执行节点');
check(!await page.evaluate(()=>[...document.querySelectorAll('button')].some(button=>['保存进度','暂存签退','提交调试回单'].includes(button.textContent.trim()))),'无需调试出现执行按钮');
result.push({noneSkipped:true});
await fs.writeFile(fixturePath+'/browser-results.json',JSON.stringify({at:new Date().toISOString(),boundary:'真实React和真实调试服务，隔离持久化/上传，未模拟真实定位成功',result},null,2));
console.log(JSON.stringify(result));
