const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
await page.evaluate(()=>{
  const input=document.querySelector('input[aria-label="调试检查清单"]');
  if(input.disabled)throw Error('Upload disabled');
  const dt=new DataTransfer();dt.items.add(new File(['isolated attachment bytes'],'调试准备清单.txt',{type:'text/plain'}));
  input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
});
await page.waitForFunction(()=>document.body.textContent.includes('调试准备清单.txt'));
await page.evaluate(()=>{
  const input=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('本次完成情况')).querySelector('textarea');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'上传准备清单');
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='保存进度').click());
await page.waitForFunction(async()=>{const d=await(await fetch('/api/fixture/state')).json();return d.doc.revision===2;});
await page.reload();
await page.waitForFunction(()=>document.body.textContent.includes('调试执行情况'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('设备调试')).click());
console.log(await page.evaluate(async()=>{
  const d=await(await fetch('/api/fixture/state')).json();
  if(d.doc.state.draft.files.debugInspection.length!==1||d.doc.state.visits.length||!document.body.textContent.includes('调试准备清单.txt'))throw Error('Attachment refresh failed');
  return {revision:d.doc.revision,attachments:d.attachments,saveCount:d.doc.saves.length,visits:d.doc.state.visits.length};
}));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('客户培训')).click());
console.log(await page.snapshot({scope:'full_page'}));
