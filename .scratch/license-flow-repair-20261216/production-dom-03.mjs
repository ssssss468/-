const task=await useTaskSpace('ais-license-repair-production-20261216');
const page=task.page('p1');
await page.waitForFunction(()=>!document.querySelector('.ant-modal .anticon-loading'),undefined,{timeout:20000}).catch(()=>{});
console.log(await page.evaluate(()=>({text:document.querySelector('.ant-modal')?.innerText,inputs:[...document.querySelectorAll('.ant-modal input')].map(x=>({id:x.id,placeholder:x.placeholder,disabled:x.disabled})),selects:[...document.querySelectorAll('.ant-modal .ant-select')].map(x=>({id:x.querySelector('input')?.id,text:x.textContent}))})));
