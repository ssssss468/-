const task=await useTaskSpace('ais-license-repair-production-20261216');const page=task.page('p1');
await page.evaluate(()=>document.querySelector('.ant-modal #apply_type').closest('.ant-select').querySelector('.ant-select-content').dispatchEvent(new MouseEvent('mousedown',{bubbles:true})));
console.log(await page.evaluate(()=>[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')].map(x=>x.innerText)));
