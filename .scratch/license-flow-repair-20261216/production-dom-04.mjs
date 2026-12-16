const task=await useTaskSpace('ais-license-repair-production-20261216');const page=task.page('p1');
await page.evaluate(()=>document.querySelector('#apply_type').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true})));
console.log(await page.snapshot());
