const task = await useTaskSpace('h5-order-list-source-20261216');
const page = task.page('p1');
await page.evaluate(() => {
 window.__h5ConnectivityCreate = [];
 const open=XMLHttpRequest.prototype.open;
 XMLHttpRequest.prototype.open=function(method,url,...rest){
  if(method.toUpperCase()==='POST'&&String(url).includes('/tickets/delivery')){
   this.addEventListener('load',()=>{
    let body;try{body=JSON.parse(this.responseText)}catch{body={unparseable:true}}
    window.__h5ConnectivityCreate.push({status:this.status,id:body.id,ticketNo:body.ticketNo,statusValue:body.status,error:body.error?.message});
   });
  }
  return open.call(this,method,url,...rest);
 };
 [...document.querySelectorAll('[role="dialog"] button')].find(b=>b.innerText==='创建工单').click();
});
await page.waitForFunction(() => window.__h5ConnectivityCreate.length>0 || [...document.querySelectorAll('[role="dialog"] [role="alert"]')].length>0,undefined,{timeout:45000});
const result=await page.evaluate(()=>({at:new Date().toISOString(),result:window.__h5ConnectivityCreate,dialogs:[...document.querySelectorAll('[role="dialog"]')].map(el=>el.innerText),notifications:document.querySelector('[data-sonner-toaster]')?.innerText}));
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/pc-page-create.json',JSON.stringify(result,null,2));
console.log(result);
