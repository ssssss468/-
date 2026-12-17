import fs from 'node:fs/promises';
const task=await useTaskSpace('subsystem-create-development-20261216');const page=task.page('p1');
await page.evaluate(()=>{const n=document.querySelector('#subsystem-project-search');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,'内部测试');n.dispatchEvent(new Event('input',{bubbles:true}));});
await page.waitForFunction(()=>!document.querySelector('[role="dialog"]').innerText.includes('正在读取项目'));
await page.evaluate(()=>document.querySelector('button[aria-label="所属项目"]').click());
console.log(await page.snapshot({scope:'full_page'}));
