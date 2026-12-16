const task = await useTaskSpace('requirement-field-visibility-20261216');
const tabs = await task.tabs();
const page = tabs.some(tab => tab.label === 'p2') ? task.page('p2') : await task.newPage();
console.log({page:page.label});
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/4b59ef05-5e3b-4c48-82b8-931bd421d125');
await page.waitForFunction(() => document.body.innerText.includes('SC-202612-067'), undefined, {timeout:20000});
const result = await page.evaluate(() => {
  const text = document.body.innerText;
  const labels = ['服务商信息','施工服务商','调试服务商','协助调试服务商','预期施工开始时间','预期施工结束时间','施工清单','施工交底资料','调试交底资料'];
  return {
    ticket:'SC-202612-067',present:Object.fromEntries(labels.map(label => [label,text.includes(label)])),
    basis:{construction:text.includes('无需施工'),debugging:text.includes('无需调试')},
    basicBeforeProviders:text.indexOf('基础信息') < text.indexOf('服务商信息'),
  };
});
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility/evidence/production-browser-before.json',JSON.stringify(result,null,2));
console.log(result);
console.log(await page.snapshot());
