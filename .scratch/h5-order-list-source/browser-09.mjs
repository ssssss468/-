const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/d0b3fa9c-8b1b-44e3-8852-13b11d64fdc5');
await page.waitForFunction(()=>document.body.innerText.includes('SC-202612-065'));
console.log((await page.snapshot({scope:'full_page'})).slice(-9500));
