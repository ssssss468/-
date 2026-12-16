import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task=await useTaskSpace('customer-evaluation-dom'),page=task.page('p1'),results=[];
const base='http://127.0.0.1:5379';
async function navigate(q){await page.goto(base+'?'+q);await page.waitForFunction(()=>document.querySelector('nav button')||document.querySelector('h1'),undefined,{timeout:15000});}
async function click(text){await page.evaluate(text=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(text));if(!b)throw Error('missing '+text);b.click();},text);}
async function record(label,fn){await fn();results.push(label);}
for(const requirement of ['online','offline_customer','offline_ours','none'])for(const debug of [false,true]){
 await navigate('scene=construction&requirement='+requirement+(debug?'&debug':''));
 await record('施工 '+requirement+' 调试'+debug+' 六节点含独立评价',async()=>assert.ok(await page.evaluate(()=>document.querySelectorAll('nav button').length===6&&[...document.querySelectorAll('nav button')].some(b=>b.textContent.includes('客户评价')))));
 await click('客户评价');await page.waitForSelector('img[alt="施工客户评价二维码"]');
 await record('施工 '+requirement+' 调试'+debug+' 评价前置说明与二维码',async()=>assert.ok(await page.evaluate(()=>document.body.textContent.includes('施工资料提交并审核通过后'))));
}
for(const requirement of ['online','offline_customer','offline_ours','none']){
 await navigate('scene=debugging&requirement='+requirement);
 await record('调试 '+requirement+' 保留客户评价',async()=>assert.ok(await page.evaluate(()=>[...document.querySelectorAll('nav button')].some(b=>b.textContent.includes('客户评价')))));
 await click('客户评价');
 await record('调试 '+requirement+' 回单前等待说明',async()=>assert.ok(await page.evaluate(()=>document.body.textContent.includes('尚未提交')&&document.body.textContent.includes('前往完成'))));
}
for(const scene of ['construction','debugging'])for(const mode of ['readonly','review']){
 await navigate('scene='+scene+'&'+mode+'&ready&complete');
 await record(scene+' '+mode+' 客户节点真实已完成',async()=>assert.ok(await page.evaluate(()=>[...document.querySelectorAll('nav button')].some(b=>b.textContent.includes('客户评价')&&b.textContent.includes('已完成')))));
 await click('客户评价');
 await record(scene+' '+mode+' 展示客户已提交结果',async()=>assert.ok(await page.evaluate(()=>document.body.textContent.includes('已提交'))));
}
await navigate('scene=construction-customer&requirement=none');
await record('施工客户前置未就绪禁用提交',async()=>assert.ok(await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>b.disabled&&b.textContent.includes('审核通过')))));
await navigate('scene=debugging-customer&requirement=none');
await record('调试客户回单前无提交按钮',async()=>assert.ok(await page.evaluate(()=>!document.querySelector('button')&&document.body.textContent.includes('当前尚不能提交'))));
await navigate('scene=construction-customer&requirement=none&debug&ready');
await record('有调试施工只评价不含验收模板',async()=>assert.ok(await page.evaluate(()=>document.querySelector('textarea[aria-label="评价意见"]')&&!document.querySelector('[aria-label="验收结果"]'))));
await page.evaluate(()=>{const n=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(n,'施工独立评价');n.dispatchEvent(new Event('input',{bubbles:true}));});
await click('确认并提交客户评价');await page.waitForFunction(()=>document.body.textContent.includes('施工客户评价已提交'));
await record('施工评价提交独立记录未完成调试',async()=>assert.ok(await page.evaluate(()=>window.documents.construction.state.customerReceivedAt&&!window.documents.debugging.state.customerAt&&window.posts.length===1)));
await page.reload();await page.waitForFunction(()=>document.body.textContent.includes('施工客户评价已提交'));
results.push('施工客户评价提交刷新回显');
await navigate('scene=construction-customer&requirement=offline_ours&ready');
await record('无需调试我方模板展示验收信息必填',async()=>assert.ok(await page.evaluate(()=>['是否验收正常','验收人','验收时间','验收结果','移交内容说明','客户评价时长（分钟）'].every(k=>document.querySelector('[aria-label="'+k+'"]')?.required))));
await page.evaluate(()=>{const values={'是否验收正常':'是','验收人':'隔离客户','验收时间':'2026-12-16T10:00','验收结果':'合格','移交内容说明':'资料已移交','客户评价时长（分钟）':'10'};for(const [label,value] of Object.entries(values)){const n=document.querySelector('[aria-label="'+label+'"]');const proto=n.tagName==='SELECT'?HTMLSelectElement.prototype:n.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(n,value);n.dispatchEvent(new Event(n.tagName==='SELECT'?'change':'input',{bubbles:true}));}});
await click('确认并提交客户评价');await page.waitForFunction(()=>document.body.textContent.includes('施工客户评价已提交'));
await record('施工我方模板完整填写提交及回显',async()=>assert.ok(await page.evaluate(()=>document.body.textContent.includes('隔离客户')&&document.body.textContent.includes('资料已移交'))));
await navigate('scene=debugging-customer&requirement=none&ready');await click('确认调试服务并提交评价');await page.waitForFunction(()=>document.body.textContent.includes('调试客户评价已提交'));
await record('无需验收调试仍可真实提交独立评价',async()=>assert.ok(await page.evaluate(()=>window.documents.debugging.state.customerAt&&!window.documents.construction.state.customerReceivedAt&&window.posts.length===1)));
await page.reload();await page.waitForFunction(()=>document.body.textContent.includes('调试客户评价已提交'));results.push('调试评价刷新回显');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-customer-evaluation/aiservice-src/.scratch/customer-evaluation-nodes/results/ui-dom.json',JSON.stringify({scope:'真实产品React组件及客户页面，隔离API响应，无生产写入',results},null,2));
console.log(JSON.stringify({passed:results.length,results}));



