import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src/.scratch/subsystem-create-design/ui';
const task=await useTaskSpace('subsystem-create-development-20261216');
const page=task.page('p1');
const failed=await page.evaluate(async()=>({
  text:document.querySelector('[role="dialog"]').innerText,
  locked:document.querySelector('button[aria-label="软件类型"]').disabled,
  evidence:await fetch('/__evidence').then(response=>response.json()),
}));
if(failed.evidence.rows.length!==2||!failed.locked)throw Error('Unexpected failed state');
await page.evaluate(()=>document.querySelector('[role="dialog"] button[type="submit"]').click());
await page.waitForFunction(()=>document.querySelector('[role="dialog"]')?.innerText.includes('子系统已创建'));
const recovered=await page.evaluate(async()=>({
  text:document.querySelector('[role="dialog"]').innerText,
  evidence:await fetch('/__evidence').then(response=>response.json()),
}));
if(recovered.evidence.rows.length!==2||recovered.evidence.writes.length!==2)throw Error('Recovery duplicated records');
if(new Set(recovered.evidence.rows.map(row=>row.fields['子系统编号'])).size!==2)throw Error('Same software different request did not create independent numbers');
const posts=recovered.evidence.requests.filter(request=>request.method==='POST');
if(posts.at(-1).body.requestId!==posts.at(-2).body.requestId)throw Error('Retry changed request ID');
await page.evaluate(()=>[...document.querySelector('[role="dialog"]').querySelectorAll('button')].find(node=>node.textContent==='完成').click());
await page.waitForFunction(()=>!document.querySelector('[role="dialog"]'));
await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='创建子系统').click());
await page.waitForFunction(()=>!!document.querySelector('[role="dialog"]'));
const cleanReopen=await page.evaluate(()=>!document.querySelector('[role="dialog"]').innerText.includes('子系统已创建')&&!document.querySelector('button[aria-label="软件类型"]').disabled);
await page.evaluate(()=>[...document.querySelector('[role="dialog"]').querySelectorAll('button')].find(node=>node.textContent==='取消').click());
const afterCancel=await page.evaluate(async()=>await fetch('/__evidence').then(response=>response.json()));
if(afterCancel.rows.length!==2||!cleanReopen)throw Error('Cancel or reopen failed');
await page.goto('http://127.0.0.1:5296/linked');
await page.waitForFunction(()=>document.body.innerText.includes('SYS-202612-000002'));
const linked=await page.evaluate(()=>document.body.innerText);
await fs.writeFile(dir+'/browser-recovery.json',JSON.stringify({failed,recovered,cleanReopen,afterCancelRows:afterCancel.rows.length,linked,checks:{uncertainError:true,sameRequestRecovery:true,noDuplicate:true,multipleSameSoftware:true,cancel:true,reopen:true,linkedDisplay:true},productionWrites:0},null,2));
console.log({recoveredWithoutDuplicate:true,rows:recovered.evidence.rows.length,cleanReopen,linkedDisplay:true});
