import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-home-account/aiservice-src/.scratch/home-account';
const task=await useTaskSpace('首页账号登录退出-20261217'),page=task.page('p1');
await page.cdp('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 Feishu/7.0'});await page.reload();await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'),undefined,{timeout:25000});
const rows=[];
for(const width of [390,320,1440]){
await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
const row=await page.evaluate(()=>({width:innerWidth,brandPresent:[...document.querySelectorAll('main header p')].some(n=>n.textContent==='艾服务'),account:[...document.querySelectorAll('[aria-label="账号操作"] button')].map(n=>({text:n.textContent,height:n.getBoundingClientRect().height})),overflow:document.documentElement.scrollWidth>innerWidth}));
if(row.brandPresent||row.account.length!==2||row.overflow)throw Error(JSON.stringify(row));rows.push(row);
if(width===390)await page.screenshot({path:dir+'/production-home-390.png'});
}
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='账号登录').click());await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='返回当前账号').click());await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));
await fs.writeFile(dir+'/production-dom.json',JSON.stringify({at:new Date().toISOString(),simulatedFeishuUA:true,currentPlatformIdentity:true,rows,loginEntryAndReturn:true,productionLogoutAttempted:false,productionSmsSent:false},null,2));console.log(rows);
