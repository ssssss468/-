const task=await useTaskSpace('subsystem-create-development-20261216');
const page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
console.log(await page.evaluate(async()=>({dialog:document.querySelector('[role="dialog"]')?.innerText,evidence:await fetch('/__evidence').then(response=>response.json())})));
