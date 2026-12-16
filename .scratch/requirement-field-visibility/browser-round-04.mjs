const task=await useTaskSpace('requirement-field-visibility-20261216');
const page=task.page('p1');
await page.reload();
await page.waitForFunction(()=>typeof window.setScenario==='function',undefined,{timeout:5000});
console.log(await page.snapshot());
