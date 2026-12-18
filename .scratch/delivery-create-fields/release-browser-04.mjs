const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-release-20261216');
const page = task.page('p1');
const result = await page.evaluate(() => {
  const frameDocument = document.querySelector('iframe[title="交付工单移动端"]').contentDocument;
  frameDocument.querySelector('#cardCreate').click();
  const input = frameDocument.querySelector('#fOperator');
  return { at: new Date().toISOString(), projectNameAbsent: !frameDocument.querySelector('#fProjectName'),
    operatorLabelCorrect: input.closest('.field').innerText.includes('运营方/管理方'),
    operatorRequired: input.getAttribute('aria-required') === 'true',
    maxLength: input.maxLength, writes: false };
});
if (!result.projectNameAbsent || !result.operatorLabelCorrect || !result.operatorRequired) throw Error('H5 production fields mismatch');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/d3fd654a-d01e-49b3-9f90-27a4edea3004');
await page.waitForFunction(() => Boolean(document.querySelector('[data-detail-field="运营方/管理方"]')));
result.detail = await page.evaluate(() => ({
  operatorLabelCorrect: Boolean(document.querySelector('[data-detail-field="运营方/管理方"]')),
  projectNameRetained: Boolean(document.querySelector('[data-detail-field="项目名称"]')),
}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/production-h5-detail.json', JSON.stringify(result, null, 2));
console.log(result);
