const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>{
 const frame=document.querySelector('iframe'),w=frame.contentWindow,d=frame.contentDocument;
 w.__h5CreateResults=[];
 const original=w.fetch.bind(w);
 w.fetch=async function(url,options){
  const response=await original(url,options);
  if(options?.method==='POST'&&String(url).includes('/tickets/delivery')){
   const body=await response.clone().json();
   w.__h5CreateResults.push({status:response.status,id:body.id,ticketNo:body.ticketNo,statusValue:body.status,error:body.error?.message});
  }
  return response;
 };
 d.querySelector('#ticketForm').requestSubmit();
});
await page.waitForFunction(()=>document.querySelector('iframe').contentWindow.__h5CreateResults.length>0,undefined,{timeout:45000});
await page.waitForFunction(()=>document.querySelector('iframe').contentDocument.querySelector('#successOverlay')?.classList.contains('show'),undefined,{timeout:30000});
const result=await page.evaluate(()=>{const frame=document.querySelector('iframe'),d=frame.contentDocument;return {at:new Date().toISOString(),results:frame.contentWindow.__h5CreateResults,success:d.querySelector('#successOverlay').innerText};});
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/h5-page-create.json',JSON.stringify(result,null,2));
console.log(result);
