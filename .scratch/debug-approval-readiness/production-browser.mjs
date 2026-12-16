import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-debug-readiness/aiservice-src/.scratch/debug-approval-readiness';
const probe=JSON.parse(await fs.readFile(dir+'/production-after.json','utf8'));
const release=JSON.parse(await fs.readFile(dir+'/release.json','utf8')).data;
const sample=probe.samples.find(item=>item.currentNode==='debugging'&&item.readiness&&!item.readiness.preserved&&!item.readiness.ready)??probe.samples.find(item=>item.status===200&&item.currentNode==='debugging');
if(!sample)throw Error('No accessible debugging sample');
const task=await useTaskSpace('debug-approval-readiness');
const page=task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/'+sample.ticketId+'?category=debugging&task=debugging');
await page.waitForFunction(()=>document.body.innerText.includes('节点状态')||document.body.innerText.includes('仅本工单调试'));
const result=await page.evaluate(()=>({
  url:location.href,
  text:document.body.innerText,
  notice:document.querySelector('[aria-label="调试准备条件"]')?.innerText??null,
  departure:[...document.querySelectorAll('button')].filter(button=>button.textContent==='出发打卡').map(button=>({disabled:button.disabled})),
  scripts:[...document.scripts].map(script=>script.src).filter(url=>url.includes('/client/assets/')),
}));
if(!result.scripts.some(url=>url.includes('/'+release.commit_id+'/')))throw Error('Release resource mismatch');
if(sample.readiness&&!sample.readiness.ready&&!sample.readiness.preserved){
  if(!result.notice)throw Error('Waiting reason not displayed');
  if(result.departure.some(button=>!button.disabled))throw Error('Unready task allows departure');
}
await fs.writeFile(dir+'/production-dom.json',JSON.stringify({at:new Date().toISOString(),ticketNo:sample.ticketNo,taskStatus:sample.taskStatus,...result,businessWrites:0},null,2));
console.log({ticketNo:sample.ticketNo,taskStatus:sample.taskStatus,notice:result.notice,releaseMatches:true,businessWrites:0});
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
const url=await page.url();
const online={at:new Date().toISOString(),url,synced:false,loginRequired:url.includes('/login')};
await fs.writeFile(dir+'/online-sync.json',JSON.stringify(online,null,2));
console.log({onlineBaselineSync:online});
