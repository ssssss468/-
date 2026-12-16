const task=await useTaskSpace('basic-info-first-20261216');const p=task.page('p1');
console.log(await p.evaluate(()=>({url:location.href,text:document.body.innerText.slice(-9000)})));
await p.goto('http://127.0.0.1:5278/pc');await p.waitForFunction(()=>document.body.innerText.includes('基础信息'));
console.log(await p.snapshot({scope:'full_page'}));
