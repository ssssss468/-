const task=await useTaskSpace('ais-license-repair-production-20261216');const page=task.page('p1');
await page.evaluate(()=>[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent==='常规软件授权').click());
await page.waitForFunction(()=>document.querySelector('.ant-modal')?.innerText.includes('常规软件授权流程'),undefined,{timeout:15000});
const result=await page.evaluate(()=>({type:'常规软件授权',manualCompanyEnabled:!document.querySelector('.ant-modal #service_company')?.disabled,text:document.querySelector('.ant-modal')?.innerText}));
const fs=await import('node:fs/promises');await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/production-dom-regular.json',JSON.stringify(result,null,2));console.log(result);
await page.evaluate(()=>document.querySelector('.ant-modal #apply_type').closest('.ant-select').querySelector('.ant-select-content').dispatchEvent(new MouseEvent('mousedown',{bubbles:true})));
console.log(await page.evaluate(()=>[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')].map(x=>x.innerText)));
