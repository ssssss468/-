const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('button[aria-label="销售合同"]').click());
await page.waitForFunction(() => !!document.querySelector('input[placeholder="输入合同号或名称"]'));
await page.evaluate(() => {
 const el=document.querySelector('input[placeholder="输入合同号或名称"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'AKE-X202612-125');
 el.dispatchEvent(new Event('input',{bubbles:true}));
});
console.log((await page.snapshot({scope:'full_page'})).slice(-6000));
