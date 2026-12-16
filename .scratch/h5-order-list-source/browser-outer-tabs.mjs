const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p3');
const checks=[];
for(const name of ['流程与职责','字段与来源','体验 H5']){
 await page.evaluate(name=>[...document.querySelectorAll('button')].find(b=>b.innerText===name).click(),name);
 checks.push(await page.evaluate(name=>({tab:name,text:document.body.innerText.slice(0,2500),iframe:document.querySelector('iframe')?.src}),name));
}
const fs=await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/outer-tabs.json',JSON.stringify(checks,null,2));
console.log(checks.map(x=>({tab:x.tab,hasArchiveNote:x.text.includes('历史'),length:x.text.length,iframe:x.iframe})));
