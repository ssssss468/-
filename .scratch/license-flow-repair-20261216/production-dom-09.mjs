const task=await useTaskSpace('ais-license-repair-production-20261216');const page=task.page('p1');const fs=await import('node:fs/promises');
await page.evaluate(()=>document.querySelector('.ant-modal #apply_type').closest('.ant-select').querySelector('.ant-select-content').dispatchEvent(new MouseEvent('mousedown',{bubbles:true})));
await page.evaluate(()=>[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent==='特批授权').click());
await page.waitForFunction(()=>{const s=document.querySelector('.ant-modal')?.innerText??'';return s.includes('常规软件授权流程')&&!s.includes('正在读取当前审批所需资料')},undefined,{timeout:15000});
const result=await page.evaluate(()=>({type:'特批授权',text:document.querySelector('.ant-modal')?.innerText}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/production-dom-special.json',JSON.stringify(result,null,2));console.log(result);
