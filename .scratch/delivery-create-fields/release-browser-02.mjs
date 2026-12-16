const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-release-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/delivery');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText.includes('新建工单')));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText.includes('新建工单')).click());
await page.waitForFunction(() => Boolean(document.querySelector('input[name="values.operatorInfo"]')));
const result = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  const input = dialog.querySelector('input[name="values.operatorInfo"]');
  const text = dialog.innerText;
  return { at: new Date().toISOString(), projectNameAbsent: !text.includes('项目名称'),
    operatorLabelCorrect: text.includes('运营方/管理方 *'),
    operatorRequired: input.getAttribute('aria-required') === 'true', maxLength: input.maxLength,
    assets: [...document.scripts].map(script => script.src).filter(Boolean),
    labels: [...dialog.querySelectorAll('label')].map(label => label.innerText),
    writes: false };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/production-pc.json', JSON.stringify(result, null, 2));
console.log(result);
if (!result.projectNameAbsent || !result.operatorLabelCorrect || !result.operatorRequired) throw Error('Production create fields mismatch');
