const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/delivery');
await page.waitForFunction(()=>!!document.querySelector('button[aria-label="编辑工单 SC-202612-065"]'),undefined,{timeout:30000});
await page.evaluate(()=>document.querySelector('button[aria-label="编辑工单 SC-202612-065"]').click());
await page.waitForFunction(()=>!!document.querySelector('input[name="operatorInfo"]'),undefined,{timeout:30000});
console.log(await page.evaluate(()=>({dialogs:[...document.querySelectorAll('[role="dialog"]')].map(el=>el.innerText),inputs:[...document.querySelectorAll('[role="dialog"] input')].map(el=>({name:el.name,value:el.value}))})));
