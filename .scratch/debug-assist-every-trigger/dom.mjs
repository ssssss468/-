const task=await createTaskSpace('assist-every-trigger-20261216');const page=task.page('p1');
await page.goto('http://127.0.0.1:5197');console.log(await page.snapshot());
await page.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='选择').click());
await page.waitForFunction(()=>!!document.querySelector('select'));
for(const staffId of ['primary','primary','helper','helper']){
 await page.evaluate(id=>{const el=document.querySelector('select');el.value=id;el.dispatchEvent(new Event('change',{bubbles:true}));},staffId);
 await page.waitForFunction(()=>![...document.querySelectorAll('button')].find(x=>x.textContent==='发送协助调试通知').disabled);
 const count=await page.evaluate(()=>window.calls.length);
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='发送协助调试通知').click());
 await page.waitForFunction(n=>window.calls.length===n+1&&document.querySelector('select').value==='',count);
}
console.log(await page.evaluate(()=>({calls:window.calls,oldBlocker:document.body.textContent.includes('重复选择不会'),notice:document.body.textContent.includes('重复选择当前协助人、与原调试服务商相同也会发送')})));
await task.finish({keep:[]});
