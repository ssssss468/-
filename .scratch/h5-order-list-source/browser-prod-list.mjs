const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
if(!(await page.url()).endsWith('/delivery/m/home'))await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument?.querySelector('#ticketList')?.innerText.includes('SC-202612-065'),undefined,{timeout:45000});
const list=await page.evaluate(()=>{
 const frame=document.querySelector('iframe'),d=frame.contentDocument;
 const item=frame.contentWindow.sessionTickets.find(t=>t.ticketNo==='SC-202612-065');
 const result={at:new Date().toISOString(),name:d.querySelector('#helloUser').innerText,title:d.querySelector('#listTitle').innerText,status:d.querySelector('#listStatus').innerText,count:d.querySelectorAll('.t-card').length,id:item.id,ticketNo:item.ticketNo,stage:item.status,firstCard:d.querySelector('.t-card')?.innerText};
 [...d.querySelectorAll('.t-card')].find(t=>t.innerText.includes('SC-202612-065')).querySelector('.view-ticket').click();
 return result;
});
await page.waitForFunction(()=>document.querySelector('iframe')?.contentDocument?.querySelector('#dtBody')?.innerText.includes('PC修改后H5详情实时回读-20261216-v2'),undefined,{timeout:45000});
const detail=await page.evaluate(()=>{const d=document.querySelector('iframe').contentDocument;return {no:d.querySelector('#dtNo').innerText,badge:d.querySelector('#dtBadge').innerText,text:d.querySelector('#dtBody').innerText,source:d.querySelector('#dtSource').innerText};});
if(list.id!=='d0b3fa9c-8b1b-44e3-8852-13b11d64fdc5')throw Error('ID mismatch');
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/production-h5-list-detail.json',JSON.stringify({list,detail},null,2));
console.log({list,detail});
