const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
const fs = await import('node:fs/promises');
const checks = {};
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/start');
await page.waitForFunction(() => document.body.innerText.includes('工单服务'));
checks.home = await page.evaluate(() => ({title:document.body.innerText,links:[...document.querySelectorAll('main a')].map(a=>({text:a.innerText,href:a.getAttribute('href')}))}));
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('form') || document.querySelector('iframe')?.contentDocument?.body.innerText.includes('创建'));
checks.create = await page.evaluate(() => {
  const doc=document.querySelector('iframe')?.contentDocument ?? document;
  return {title:doc.title,labels:[...doc.querySelectorAll('label')].map(e=>e.innerText),selects:[...doc.querySelectorAll('select')].map(s=>({id:s.id,options:[...s.options].map(o=>({value:o.value,label:o.label}))})),fields:[...doc.querySelectorAll('input,textarea')].map(e=>({id:e.id,type:e.type,required:e.required,disabled:e.disabled}))};
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness/results/production-mobile-fields.json',JSON.stringify(checks,null,2));
console.log(JSON.stringify(checks));
