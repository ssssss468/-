import fs from 'node:fs/promises';
const existing=(await listTaskSpaces()).find(space=>space.name==='process-checklist-only');
const task=existing?await useTaskSpace('process-checklist-only'):await createTaskSpace('process-checklist-only');
const page=task.page('p1'),directory='C:/Users/AZP-G0568/.codex/worktrees/ais-process-checklist/aiservice-src/.scratch/process-checklist-only';
const check=(value,message)=>{if(!value)throw Error(message);};
const click=async label=>page.evaluate(label=>{
  const button=[...document.querySelectorAll('button')].find(button=>button.textContent.trim()===label);
  if(!button||button.disabled)throw Error('按钮不可用 '+label);button.click();
},label);
async function process(){
  await page.evaluate(()=>[...document.querySelectorAll('nav button')].find(button=>button.querySelector('.node-label')?.textContent==='施工过程影像').click());
  await page.waitForFunction(()=>document.querySelector('[aria-current=step] .node-label')?.textContent==='施工过程影像');
}
const state=async()=>JSON.parse((await page.fetch('/api/fixture/state')).body);
async function reset(options,readonly=false){
  await page.goto('http://127.0.0.1:5273');
  await page.fetch('/api/fixture/reset',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(options)});
  await page.goto('http://127.0.0.1:5273/'+(readonly?'?readonly':''));
  await page.waitForFunction(()=>!!document.querySelector('nav button'));
  await process();
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
const results=[];
await reset({dynamic:true,legacy:true});
const fields=await page.evaluate(()=>[...document.querySelectorAll('input')].map(input=>({type:input.type,label:input.getAttribute('aria-label')})));
check(fields.length===2&&fields.every(field=>field.type==='file'),'过程输入应仅为两条清单上传');
check(!await page.evaluate(()=>/隐蔽工程随工记录表|增加记录|完成比例|当日进度说明|进度更新/.test(document.body.innerText)),'固定字段仍显示');
await click('提交施工资料');await page.waitForFunction(()=>!!document.querySelector('[role=dialog]'));
check(!await page.evaluate(()=>document.querySelector('[role=dialog]').innerText.includes('随工')),'提交仍要求随工');
check((await state()).writes===1,'缺项提交产生写入');
await click('继续填写');
const labels=fields.map(field=>field.label);
for(const label of labels){
  await page.setInputFiles('input[aria-label="'+label+'"]',[directory+'/attachment.png']);
  await page.waitForFunction(label=>{
    const section=document.querySelector('input[aria-label="'+label+'"]').closest('section');
    return section.innerText.includes('已上传 1');
  },label);
}
await click('暂存');await page.waitForFunction(async()=>{const data=await(await fetch('/api/fixture/state')).json();return data.state.draft.files['budget:b']?.length===1;});
await page.reload();await page.waitForFunction(()=>!!document.querySelector('nav button'));await process();
check((await state()).state.draft.hiddenRecords[0].item==='历史未填','旧记录被清空');
check((await state()).state.draft.progressNote==='历史进度资料','旧进度被清空');
check((await state()).state.draft.files['budget:a'].length===1,'重开丢附件');
await page.screenshot({path:directory+'/process-dynamic.png'});
await click('提交施工资料');
await page.waitForFunction(async()=>!!(await(await fetch('/api/fixture/state')).json()).state.submittedAt);
check((await state()).state.review.result==='pending','未进入原施工审核');
results.push({dynamic:true,onlyChecklistInputs:true,missingPhotosBlocked:true,uploadSaveReload:true,legacyDataPreserved:true,submitWithoutLegacyCompletenessGate:true});
await reset({dynamic:false});
check(await page.evaluate(()=>document.body.innerText.includes('施工清单没有需要拍照的过程项目')),'无过程项空态缺失');
check(await page.evaluate(()=>document.querySelectorAll('input').length===0),'无过程项目仍有填写项');
await click('提交施工资料');
await page.waitForFunction(async()=>!!(await(await fetch('/api/fixture/state')).json()).state.submittedAt);
check((await state()).state.draft.hiddenRecords.length===0,'提交时生成了随工记录');
results.push({emptyChecklistProcess:true,noExtraInputs:true,emptyLegacyRecordsCanSubmit:true});
await reset({dynamic:false,ready:false});
check(await page.evaluate(()=>document.body.innerText.includes('施工清单校验尚未接入')),'清单错误未显示');
check(!await page.evaluate(()=>document.body.innerText.includes('施工清单没有需要拍照的过程项目')),'错误被误作有效空清单');
await click('提交施工资料');await page.waitForFunction(()=>!!document.querySelector('[role=dialog]'));
check((await state()).writes===1,'清单错误仍产生提交');
results.push({unavailableChecklistBlocked:true,errorDistinctFromEmpty:true});
await reset({dynamic:true,legacy:true},true);
check(await page.evaluate(()=>document.querySelectorAll('input').length===0),'只读出现上传');
check(!await page.evaluate(()=>/隐蔽工程随工记录表|完成比例|当日进度说明/.test(document.body.innerText)),'只读过程区残留固定表');
results.push({readOnlyNoInputs:true});
await fs.writeFile(directory+'/browser-results.json',JSON.stringify({at:new Date().toISOString(),boundary:'实际React组件与真实施工服务HTTP，隔离持久化/清单/上传，无生产定位和业务写入',results},null,2));
console.log(JSON.stringify(results));
