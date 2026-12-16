const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('input[placeholder="输入合同号或名称"]')?.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true})));
await page.evaluate(() => {
 const set=(selector,value)=>{
  const el=document.querySelector(selector);
  if(!el)throw Error('Missing '+selector);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
 };
 set('input[aria-label="服务地址"]','广东省佛山市禅城区祖庙街道祖庙路21号');
 set('input[name="values.parkingContact"]','苏柳方【PC-H5联通测试勿施工】');
 set('input[name="values.parkingContactPhone"]','测试单，请勿联系或安排施工');
 set('input[name="values.operatorInfo"]','【测试勿施工】PC创建至H5同源验证-20261216');
 const dates=[...document.querySelectorAll('[role="dialog"] input[type="datetime-local"]')];
 for(let i=0;i<dates.length;i++){
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(dates[i],i?'2026-12-17T18:00':'2026-12-17T09:00');
  dates[i].dispatchEvent(new Event('input',{bubbles:true}));
  dates[i].dispatchEvent(new Event('change',{bubbles:true}));
 }
});
console.log(await page.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].map(el=>el.innerText)));
