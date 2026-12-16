const task=await useTaskSpace('employee-mobile-link-auth');const page=task.page('p1');
await page.evaluate(()=>{
 const phone=document.querySelector('input[placeholder="请输入手机号"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(phone,'13800138000');phone.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='获取验证码').click());
await page.waitForFunction(()=>document.body.innerText.includes('隔离验证码请求成功'),undefined,{timeout:10000});
await page.evaluate(()=>{const field=document.querySelector('input[placeholder="6位验证码"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'123456');field.dispatchEvent(new Event('input',{bubbles:true}));});
await page.evaluate(()=>document.querySelector('form').requestSubmit());
await page.waitForFunction(()=>document.body.innerText.includes('隔离测试验证码有误'),undefined,{timeout:10000});
const result=await page.evaluate(()=>({url:location.href,text:document.body.innerText,width:innerWidth,scroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('button')].map(x=>({text:x.textContent,disabled:x.disabled,height:x.getBoundingClientRect().height})),phone:document.querySelector('input[type=tel]').value}));
if(!result.url.endsWith('?category=debugging&task=debugging')||result.width!==result.scroll||result.phone!=='13800138000')throw Error('Mobile UI regression');
console.log(result);console.log(await page.snapshot());
