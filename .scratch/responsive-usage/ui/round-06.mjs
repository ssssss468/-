const task=await useTaskSpace('手机与PC页面兼容核查');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:320,height:844,deviceScaleFactor:1,mobile:true});
console.log(await page.evaluate(()=>({options:[...document.querySelectorAll('[role="option"]')].map(n=>n.textContent),dialog:[...document.querySelectorAll('[role="dialog"]')].map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width};})})));
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(n=>n.textContent.includes('隔离施工单位')).click());
await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
await page.evaluate(()=>document.querySelectorAll('div[role="combobox"]')[1].click());
await page.waitForFunction(()=>!![...document.querySelectorAll('[role="option"]')].find(n=>n.textContent.includes('隔离施工人员')));
await page.evaluate(()=>[...document.querySelectorAll('[role="option"]')].find(n=>n.textContent.includes('隔离施工人员')).click());
await page.evaluate(()=>{
 const n=document.querySelector('input[placeholder="https://xxx.feishu.cn/docs/..."]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,'https://example.feishu.cn/docs/isolated');
 n.dispatchEvent(new Event('input',{bubbles:true}));
 document.querySelector('button[aria-label="施工交底资料"]').click();
});
console.log(await page.snapshot({scope:'full_page'}));
