const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
await page.evaluate(()=>{
  const selects=[...document.querySelectorAll('select')];
  for(const [i,value] of ['一致','合格'].entries()){
    selects[i].value=value;selects[i].dispatchEvent(new Event('change',{bubbles:true}));
  }
  const input=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('本次完成情况')).querySelector('textarea');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'未关联子系统，先保存核查资料');
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='保存进度').click());
await page.waitForFunction(async()=>{const data=await(await fetch('/api/fixture/state')).json();return data.doc.revision===1;});
console.log(await page.evaluate(async()=>{
  const data=await(await fetch('/api/fixture/state')).json();
  if(data.doc.state.visits.length||data.doc.state.draft.values.equipmentConsistent!=='一致'||!data.snapshots[0].executionPayload.preparation)throw Error('Preparation persistence failed');
  return {revision:data.doc.revision,status:data.doc.status,draft:data.doc.state.draft,save:data.doc.saves[0],completionDisabled:[...document.querySelectorAll('button')].find(b=>b.textContent==='完成现场核查')?.disabled};
}));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('设备调试')).click());
console.log(await page.snapshot({scope:'full_page'}));
