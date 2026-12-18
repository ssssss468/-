const task = await useTaskSpace('requirement-field-visibility-20261216');
const page = task.page('p2');
await page.waitForFunction(() => document.body.innerText.includes('基础信息') && document.body.innerText.includes('验收要求'), undefined, {timeout:30000});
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
console.log(await page.snapshot({scope:'full_page'}));
