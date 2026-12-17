import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-home-account/aiservice-src/.scratch/home-account';
const task=await createTaskSpace('首页已登录隐藏登录-20261217'),page=task.page('p1');
await page.goto('http://127.0.0.1:5301/delivery/m/start');await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));
const rows=[];
for(const width of [320,390,1440]){
await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
const row=await page.evaluate(()=>({width:innerWidth,buttons:[...document.querySelectorAll('[aria-label="账号操作"] button')].map(n=>n.textContent),overflow:document.documentElement.scrollWidth>innerWidth}));assert.deepEqual(row.buttons,['退出账号']);assert(!row.overflow);rows.push(row);
}
await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='退出账号').click());await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));
await page.reload();await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));rows.push({logoutShowsLogin:true,reloadStaysAtLogin:true});
await fs.writeFile(dir+'/hide-login-browser.json',JSON.stringify(rows,null,2));console.log(rows);
