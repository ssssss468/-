import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const task=await createTaskSpace('debug-transfer-choice-release'),page=task.page('p1');
const results=[];
for(const route of ['/','/mobile']){
 await page.goto('http://127.0.0.1:5317'+route);
 await page.waitForFunction(()=>document.querySelectorAll('input[type=radio]').length===2);
 for(const width of [320,390,1440]){
  await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
  const state=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,radios:[...document.querySelectorAll('input[type=radio]')].map(n=>n.checked),disabled:[...document.querySelectorAll('button')].find(n=>n.textContent==='确认并推送')?.disabled}));
  assert(!state.overflow);assert(state.radios.every(x=>!x));assert(state.disabled);results.push({route,width,...state});
 }
 await page.evaluate(()=>document.querySelectorAll('input[type=radio]')[0].click());
 await page.waitForFunction(()=>!!document.querySelector('[aria-label="新的内部调试服务商"]'));
 assert(await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='确认并推送').disabled));
 await page.evaluate(()=>document.querySelectorAll('input[type=radio]')[1].click());
 await page.waitForFunction(()=>!document.querySelector('[aria-label="新的内部调试服务商"]'));
 await page.evaluate(()=>[...document.querySelectorAll('button')].find(n=>n.textContent==='确认并推送').click());
 await page.waitForFunction(()=>[...document.querySelectorAll('input[type=radio]')].every(n=>!n.checked));
 results.push({route,internalRequiresPerson:true,externalHidesPerson:true,submitted:true});
}
const requests=JSON.parse((await page.fetch('/requests')).body);assert.equal(requests.length,2);assert(requests.every(r=>r.path.endsWith('/external')&&JSON.stringify(r.body)==='{"revision":7}'));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-debug-transfer-choice/aiservice-src/.scratch/debug-transfer-choice/browser-results.json',JSON.stringify({results,requests},null,2));console.log({passed:results.length,requests});
