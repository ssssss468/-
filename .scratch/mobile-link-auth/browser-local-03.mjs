const task=await useTaskSpace('employee-mobile-link-auth');const page=task.page('p1');
console.log(await page.evaluate(()=>({url:location.href,text:document.body.innerText,width:innerWidth,scroll:document.documentElement.scrollWidth,phone:document.querySelector('input[type=tel]')?.value,buttons:[...document.querySelectorAll('button')].map(x=>({text:x.textContent,disabled:x.disabled,height:x.getBoundingClientRect().height}))})));
console.log(await page.snapshot());
