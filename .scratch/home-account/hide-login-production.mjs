import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-home-account/aiservice-src/.scratch/home-account';
const task=await useTaskSpace('首页已登录隐藏登录-20261217'),page=task.page('p1');
await page.cdp('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 Feishu/7.0'});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/start');
await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'),undefined,{timeout:25000});
const rows=[];
for(const width of [390,320,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
 const row=await page.evaluate(()=>({width:innerWidth,buttons:[...document.querySelectorAll('[aria-label="账号操作"] button')].map(n=>n.textContent),overflow:document.documentElement.scrollWidth>innerWidth}));
 if(row.buttons.length!==1||row.buttons[0]!=='退出账号'||row.overflow)throw Error(JSON.stringify(row));rows.push(row);
}
await fs.writeFile(dir+'/hide-login-production.json',JSON.stringify({rows,simulatedFeishuUA:true,currentPlatformIdentity:true,productionLogoutAttempted:false},null,2));console.log(rows);
