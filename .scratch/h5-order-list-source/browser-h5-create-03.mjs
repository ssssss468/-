const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>document.querySelector('iframe').contentDocument.querySelector('#btnGoList').click());
await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument.querySelector('#ticketList')?.innerText.includes('SC-202612-066'),undefined,{timeout:45000});
const mobile=await page.evaluate(()=>{
 const frame=document.querySelector('iframe'),d=frame.contentDocument;
 const row=frame.contentWindow.sessionTickets.find(t=>t.ticketNo==='SC-202612-066');
 return {at:new Date().toISOString(),count:d.querySelectorAll('.t-card').length,title:d.querySelector('#listTitle').innerText,id:row.id,no:row.ticketNo,status:row.status};
});
if(mobile.id!=='6117f95c-c060-455b-aca4-4c71a29240d1')throw Error('Mobile reverse create ID mismatch');
await page.evaluate(()=>document.querySelector('iframe').contentDocument.querySelector('#pcListLink').click());
await page.waitForFunction(()=>!![...document.querySelectorAll('a')].find(a=>a.innerText==='SC-202612-066'),undefined,{timeout:45000});
const pc=await page.evaluate(()=>{
 const anchor=[...document.querySelectorAll('a')].find(a=>a.innerText==='SC-202612-066');
 return {url:location.href,id:anchor.href.split('/').at(-1),row:anchor.closest('tr')?.innerText};
});
if(pc.id!==mobile.id)throw Error('PC reverse create ID mismatch');
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/production-h5-to-pc.json',JSON.stringify({mobile,pc},null,2));
console.log({mobile,pc});
