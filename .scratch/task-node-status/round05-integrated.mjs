const assert=(await import('node:assert/strict')).default;
const fs=await import('node:fs/promises');
const task=await createTaskSpace('task-node-status-integrated-20261216');
const page=task.page('p1');
const out=[];
const go=async(query)=>{await page.goto('http://127.0.0.1:5198/?'+query);await page.waitForFunction(()=>!!document.querySelector('.node-completion'),undefined,{timeout:10000});};
const states=()=>page.evaluate(()=>[...document.querySelectorAll('.node-completion')].map(x=>x.textContent.trim()));
for(const width of [320,375,430]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:812,deviceScaleFactor:1,mobile:true});
 for(const complete of [false,true]){
  await go('scene=construction'+(complete?'&complete':''));
  assert.deepEqual(await states(),Array(6).fill(complete?'已完成':'未完成'));
  const layout=await page.evaluate(()=>{const a=[...document.querySelectorAll('nav button')].map(x=>x.getBoundingClientRect());return {columns:new Set(a.map(x=>Math.round(x.left))).size,rows:new Set(a.map(x=>Math.round(x.top))).size,overflow:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll('nav .node-label,nav .node-completion')].some(x=>x.scrollWidth>x.clientWidth+1)};});
  assert.deepEqual(layout,{columns:3,rows:2,overflow:false,clipped:false});
  for(let i=0;i<6;i++){
   await page.evaluate(i=>document.querySelectorAll('nav button')[i].click(),i);
   assert.deepEqual(await states(),Array(6).fill(complete?'已完成':'未完成'));
  }
  out.push({scene:'construction',width,complete,layout,clicked:6});
  if(width===375&&!complete){const shot=await page.cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-task-node-status/aiservice-src/.scratch/task-node-status/construction-375.png',Buffer.from(shot.data,'base64'));}
 }
 await go('scene=construction&noCustomer');assert.equal((await states()).length,5);
 for(const remote of [false,true]){
  await go('scene=debugging&complete'+(remote?'&remote':''));
  assert.deepEqual(await states(),Array(remote?5:8).fill('已完成'));
  const buttons=await page.evaluate(()=>document.querySelectorAll('nav button').length);
  for(let i=0;i<buttons;i++)await page.evaluate(i=>document.querySelectorAll('nav button')[i].click(),i);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  out.push({scene:'debugging',width,remote,complete:true,clicked:buttons});
 }
 await go('scene=debugging');assert.deepEqual(await states(),Array(8).fill('未完成'));
 for(const complete of [false,true]){
  await go('scene=acceptance'+(complete?'&complete':''));
  assert.deepEqual(await states(),[complete?'已完成':'未完成']);
  if(!complete){
   await page.evaluate(()=>{const n=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(n,'隔离暂存');n.dispatchEvent(new Event('input',{bubbles:true}));});
   await page.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='暂存').click());
   await page.waitForFunction(()=>window.posts.length===1,undefined,{timeout:5000});
   assert.deepEqual(await states(),['未完成']);
   await page.reload();await page.waitForFunction(()=>!!document.querySelector('.node-completion'),undefined,{timeout:5000});assert.deepEqual(await states(),['未完成']);
  }
  out.push({scene:'acceptance',width,complete,draftDoesNotComplete:!complete});
 }
}
await go('scene=construction&complete&readonly');assert.deepEqual(await states(),Array(6).fill('已完成'));
await go('scene=debugging&complete&readonly');assert.deepEqual(await states(),Array(8).fill('已完成'));
await go('scene=acceptance&complete&readonly');assert.equal(await page.evaluate(()=>!!document.querySelector('textarea')),false);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-task-node-status/aiservice-src/.scratch/task-node-status/browser-results.json',JSON.stringify({passed:true,cases:out,readonly:true},null,2));
console.log(JSON.stringify({passed:true,cases:out.length,readonly:true}));


