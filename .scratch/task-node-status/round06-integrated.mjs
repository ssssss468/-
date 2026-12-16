const assert=(await import('node:assert/strict')).default;
const task=await useTaskSpace('task-node-status-integrated-20261216');const page=task.page('p1');
const go=async(q)=>{await page.goto('http://127.0.0.1:5198/?'+q);await page.waitForFunction(()=>!!document.querySelector('.node-completion'),undefined,{timeout:8000});};
await go('scene=debugging&complete');
await page.evaluate(async()=>{window.doc.state.visits.push({...window.doc.state.visits[0],outAt:null});await window.cache.invalidateQueries();});
let labels=await page.evaluate(()=>[...document.querySelectorAll('nav button')].map(b=>({label:b.querySelector('.node-label').textContent,status:b.querySelector('.node-completion').textContent})));
assert.equal(labels.find(x=>x.label==='签到').status,'已完成');assert.equal(labels.find(x=>x.label==='暂存签退').status,'未完成');
await page.evaluate(async()=>{window.doc.state.reviewResult='returned';window.doc.state.reviewNote='隔离退回';window.doc.state.customerAt=null;window.doc.state.receiptAt=null;window.doc.state.done=window.doc.state.done.filter(x=>x!=='acceptance');await window.cache.invalidateQueries();});
assert.equal(await page.evaluate(()=>[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('客户评价')).querySelector('.node-completion').textContent),'未完成');
await go('scene=construction&complete');
await page.evaluate(async()=>{window.doc.state.submittedAt=null;window.doc.state.customerReceivedAt=null;await window.cache.invalidateQueries();});
assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.node-completion')].map(x=>x.textContent)),['已完成','已完成','未完成','未完成','未完成','未完成']);
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
for(const scene of ['construction','debugging','acceptance']){
 await go('scene='+scene+'&complete&readonly');
 await page.evaluate(()=>document.querySelector('main').className='');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.node-completion')].some(x=>{const p=x.closest('button');return p&&x.getBoundingClientRect().bottom>p.getBoundingClientRect().bottom+1;})),false);
}
console.log(JSON.stringify({passed:true,repeatVisit:true,returnedRound:true,desktopReuse:true}));

