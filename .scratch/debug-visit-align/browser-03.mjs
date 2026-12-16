const task=await useTaskSpace('调试预约签到对齐验收');const page=task.page('p1');let checks=0;const assert=(ok,msg)=>{if(!ok)throw Error(msg);checks++};
await page.evaluate(()=>{const el=document.querySelector('input[type=datetime-local]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'2026-12-16T11:30');el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
await page.evaluate(()=>[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='确定').click());
await page.waitForFunction(()=>window.doc.state.visits[0].arrivalHistory.length===1,undefined,{timeout:5000});
assert(await page.evaluate(()=>document.body.innerText.includes('11:30')),'到场更正自动保存');
await page.evaluate(()=>[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('预约上门')).click());
await page.evaluate(()=>document.querySelector('button[aria-label="预约上门时间"]').click());
console.log('PASS',checks);console.log(await page.snapshot());
