const task=await useTaskSpace('ais-license-department-permission-20261216');const page=task.page('p1');
console.log(await page.evaluate(()=>[...document.querySelectorAll('tr')].find(x=>x.innerText.includes('0.0.11'))?.outerHTML));
