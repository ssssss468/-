const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
await page.evaluate(()=>{
  const inputs=[...document.querySelectorAll('input[type="datetime-local"]')];
  for(const [i,value]of ['2026-12-16T09:00','2026-12-16T10:00'].entries()){
    if(inputs[i].disabled)throw Error('Training disabled');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[i],value);
    inputs[i].dispatchEvent(new Event('input',{bubbles:true}));
  }
  const input=[...document.querySelectorAll('label')].find(e=>e.textContent.includes('本次完成情况')).querySelector('textarea');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'准备培训时间');
  input.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='保存进度').click());
await page.waitForFunction(async()=>{const d=await(await fetch('/api/fixture/state')).json();return d.doc.revision===3;});
console.log(await page.evaluate(async()=>{
 const d=await(await fetch('/api/fixture/state')).json();
 if(d.doc.state.draft.values.trainingEnd!=='2026-12-16T10:00')throw Error('Training missing');
 return {training:d.doc.state.draft.values,preparationSaves:d.doc.saves.length};
}));
await page.goto('http://127.0.0.1:5287/?readonly');
await page.waitForFunction(()=>document.body.textContent.includes('调试执行情况'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('现场核查')).click());
console.log(await page.evaluate(()=>{
 if(document.querySelector('select')||[...document.querySelectorAll('button')].some(b=>b.textContent==='保存进度'))throw Error('Readonly mutation exposed');
 return {readonly:true,hasSavedValue:document.body.textContent.includes('一致')};
}));
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj');
console.log(await page.snapshot());
