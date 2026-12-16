const task=await useTaskSpace('ais-license-repair-production-20261216');const page=task.page('p1');
console.log(await page.evaluate(()=>document.querySelector('#apply_type').closest('.ant-select').outerHTML));
