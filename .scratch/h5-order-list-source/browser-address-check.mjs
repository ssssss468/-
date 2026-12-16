const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>{window.__addressReloadMarker=true;});
await page.cdp('Page.reload');
await page.waitForFunction(()=>!window.__addressReloadMarker&&document.querySelector('iframe')?.contentDocument?.querySelector('#ticketList')?.innerText.includes('SC-202612-066'),undefined,{timeout:45000});
const result=await page.evaluate(()=>{
 const frame=document.querySelector('iframe'),d=frame.contentDocument;
 const row=frame.contentWindow.sessionTickets.find(t=>t.ticketNo==='SC-202612-065');
 const card=[...d.querySelectorAll('.t-card')].find(c=>c.innerText.includes('SC-202612-065'));
 return {at:new Date().toISOString(),id:row.id,serviceAddress:row.serviceAddress,cardText:card.innerText,
   cardAddressMatches:!!row.serviceAddress&&card.innerText.includes(row.serviceAddress)&&card.innerText.includes('服务地址'),
   count:d.querySelectorAll('.t-card').length,identity:d.querySelector('#helloUser').innerText};
});
if(!result.cardAddressMatches)throw Error('Production list card address missing');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1040,height:1000,deviceScaleFactor:1,mobile:false});
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/production-list-address.json',JSON.stringify(result,null,2));
await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/production-h5-verified.png'});
console.log(result);
