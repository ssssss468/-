const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.waitForFunction(()=>!!document.querySelector('[data-detail-field="运营方/管理方"]'),undefined,{timeout:30000});
console.log(await page.evaluate(()=>({text:document.querySelector('[role="tabpanel"]')?.innerText,buttons:[...document.querySelectorAll('[role="tabpanel"] button')].map(b=>b.innerText)})));
