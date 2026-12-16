const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button')].find(b=>b.innerText.includes('AKE-X202612-125')).click());
await page.waitForFunction(() => !document.querySelector('input[placeholder="输入合同号或名称"]'));
await page.evaluate(() => {
 const set=(selector,value)=>{
  const el=document.querySelector(selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
 };
 set('input[aria-label="服务地址"]','广东省佛山市禅城区祖庙街道祖庙路21号');
 set('input[name="values.parkingContact"]','苏柳方【PC-H5联通测试勿施工】');
 set('input[name="values.parkingContactPhone"]','测试单，请勿联系或安排施工');
 set('input[name="values.operatorInfo"]','【测试勿施工】PC创建至H5同源验证-20261216');
});
console.log((await page.snapshot({scope:'full_page'})).slice(-7000));
