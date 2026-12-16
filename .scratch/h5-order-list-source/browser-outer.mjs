const task=await useTaskSpace('h5-order-list-source-20261216');
const page=await task.newPage();
await page.goto('file:///C:/Users/AZP-G0568/Documents/Codex/2026-12-01/https-akeparking-feishu-cn-wiki-xlccwoee6imfurkut1sca1skn7j/outputs/aiservice-construction-h5-flow.html');
console.log((await page.snapshot({scope:'full_page'})).slice(0,9500));
const fs=await import('node:fs/promises');
const result=await page.evaluate(()=>({at:new Date().toISOString(),iframe:document.querySelector('iframe')?.src,links:[...document.querySelectorAll('a')].map(a=>({text:a.innerText,href:a.href})),buttons:[...document.querySelectorAll('button')].map(b=>b.innerText),hasFakeIdentity:document.body.innerText.includes('用户1111'),hasMockControls:document.body.innerText.includes('签到定位演示')}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source/outer-page.json',JSON.stringify(result,null,2));
console.log(result);
