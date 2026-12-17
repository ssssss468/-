import fs from 'node:fs/promises';
const t=await useTaskSpace('create-no-service-level-20261217');const p=t.page('p1');
await p.reload();
await p.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.innerText==='新建工单'));
await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.innerText==='新建工单').click());
await p.waitForFunction(()=>!!document.querySelector('input[aria-label="服务地址"]'));
const pc=await p.evaluate(()=>({levelAbsent:!document.querySelector('[role=dialog]').innerText.includes('服务等级'),assets:[...document.scripts].map(s=>s.src).filter(Boolean),labels:[...document.querySelectorAll('[role=dialog] label')].map(n=>n.innerText)}));
if(!pc.levelAbsent||!pc.assets.some(s=>s.includes('b08eb198d8467581f4c2bd327579182506ff4d5a')))throw Error(JSON.stringify(pc));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-no-service-level/aiservice-src/.scratch/create-no-service-level/production-pc.json',JSON.stringify(pc,null,2));
await p.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home');
await p.waitForFunction(()=>document.body.innerText.includes('手机号登录')||!!document.querySelector('iframe[title="交付工单移动端"]')?.contentDocument?.querySelector('#cardCreate'));
if(await p.evaluate(()=>document.body.innerText.includes('手机号登录'))){console.log({pc,mobile:'短信登录门禁，未操作登录',businessWrites:0});await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-no-service-level/aiservice-src/.scratch/create-no-service-level/production.json',JSON.stringify({pc,mobile:'短信登录门禁，正式表单DOM未验',businessWrites:0},null,2));process.exit(0);}
const mobile=await p.evaluate(()=>{const d=document.querySelector('iframe[title="交付工单移动端"]').contentDocument;d.querySelector('#cardCreate').click();return {levelAbsent:!d.querySelector('#fSla')&&!d.querySelector('#ticketForm').innerText.includes('服务等级'),stalePromptAbsent:!d.documentElement.innerHTML.includes('请补充服务等级')};});
if(!mobile.levelAbsent||!mobile.stalePromptAbsent)throw Error(JSON.stringify(mobile));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-no-service-level/aiservice-src/.scratch/create-no-service-level/production.json',JSON.stringify({pc,mobile,businessWrites:0},null,2));console.log({pc,mobile,businessWrites:0});
