import fs from 'node:fs/promises';
const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src/.scratch/subsystem-create-design/ui';
const task = await useTaskSpace('subsystem-create-development-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].find(node => node.textContent === '隔离项目').click());
await page.evaluate(() => document.querySelector('button[aria-label="软件类型"]').click());
await page.waitForFunction(() => [...document.querySelectorAll('[role="option"]')].some(node => node.textContent === 'ACMS'));
await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].find(node => node.textContent === 'ACMS').click());
const before = await page.evaluate(() => ({
  text:document.querySelector('[role="dialog"]').innerText,
  fields:[...document.querySelector('[role="dialog"]').querySelectorAll('label')].map(node=>node.textContent),
  multiSelects:document.querySelector('[role="dialog"]').querySelectorAll('select[multiple]').length,
}));
if (before.text.includes('子系统名称') || before.multiSelects) throw Error('Unexpected creation fields');
await page.evaluate(() => {
  const textarea = document.querySelector('#subsystem-note');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, '隔离创建并重开回读');
  textarea.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(() => document.querySelector('[role="dialog"] button[type="submit"]').click());
await page.waitForFunction(() => document.querySelector('[role="dialog"]')?.innerText.includes('子系统已创建'));
const first = await page.evaluate(async () => ({
  text:document.querySelector('[role="dialog"]').innerText,
  evidence:await fetch('/__evidence').then(response=>response.json()),
}));
if (first.evidence.rows.length !== 1 || first.evidence.rows[0].fields['软件类型'] !== 'ACMS') throw Error('First create did not persist');
await page.evaluate(() => [...document.querySelector('[role="dialog"]').querySelectorAll('button')].find(node=>node.textContent==='完成').click());
await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
await page.reload();
await page.waitForFunction(() => document.querySelector('tbody')?.innerText.includes('SYS-'));
const reloaded = await page.evaluate(() => document.querySelector('tbody').innerText);
await fs.writeFile(dir+'/browser-first.json',JSON.stringify({before,first,reloaded,checks:{fields:true,create:true,reload:true},productionWrites:0},null,2));
console.log({firstNumber:first.evidence.rows[0].fields['子系统编号'],fields:before.fields,persistedRows:first.evidence.rows.length,reload:true});
