import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-home-account/aiservice-src/.scratch/home-account';
const task=await createTaskSpace('首页账号登录退出-20261217'),page=task.page('p1');
await page.goto('http://127.0.0.1:5301/delivery/m/start');await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));
const click=async text=>page.evaluate(text=>{const b=[...document.querySelectorAll('button')].find(n=>n.textContent.trim()===text);if(!b)throw Error('missing '+text);b.click();},text);
const results=[];
for(const width of [320,390,768,1440]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
 const row=await page.evaluate(()=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,brand:[...document.querySelectorAll('header p')].some(n=>n.textContent==='艾服务'),buttons:[...document.querySelectorAll('[aria-label="账号操作"] button')].map(n=>({text:n.textContent,height:n.getBoundingClientRect().height}))}));
 assert(!row.overflow&&!row.brand);assert.equal(row.buttons.length,2);assert(row.buttons.every(b=>b.height>=44));results.push(row);
 if(width===390)await page.screenshot({path:dir+'/home-390.png'});
}
await click('账号登录');await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));await click('返回当前账号');await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));results.push({switchCancel:true});
await page.fetch('/qa/deny');await click('退出账号');await page.waitForFunction(()=>document.body.textContent.includes('隔离退出失败'));assert(await page.evaluate(()=>!!document.querySelector('[aria-label="账号操作"]')));results.push({logoutFailureKeepsAccount:true});
await click('退出账号');await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));await page.reload();await page.waitForFunction(()=>!!document.querySelector('#employee-phone'));assert(!await page.evaluate(()=>!!document.querySelector('[aria-label="客户端入口"]')));results.push({logoutPersists:true});
const set=async(id,value)=>page.evaluate(({id,value})=>{const n=document.getElementById(id);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,value);n.dispatchEvent(new Event('input',{bubbles:true}));},{id,value});
await set('employee-phone','13800000001');await click('获取验证码');await page.waitForFunction(()=>document.body.textContent.includes('隔离验证码已发送'));await set('employee-code','9999');await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>document.body.textContent.includes('验证码有误'));await set('employee-code','0123');await page.evaluate(()=>document.querySelector('form').requestSubmit());await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));results.push({send:true,invalidCodeHandled:true,loginAndReload:true});
await page.reload();await page.waitForFunction(()=>!!document.querySelector('[aria-label="账号操作"]'));
const state=JSON.parse((await page.fetch('/qa/state')).body);assert(state.signedIn);results.push({sessionPersists:true,traffic:state.traffic});
await fs.writeFile(dir+'/browser-results.json',JSON.stringify(results,null,2));console.log(results);
