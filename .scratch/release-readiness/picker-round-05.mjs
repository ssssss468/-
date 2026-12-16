const { default: assert } = await import('node:assert/strict');
const fs = await import('node:fs/promises');
const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
const checks = [];
for (const multiple of [false, true]) {
  if (multiple) {
    await page.goto('http://127.0.0.1:18831/?multiple');
    await page.evaluate(() => document.querySelector('[aria-label="选择关联档案"]').click());
    await page.waitForFunction(() => document.querySelector('.picker-option'));
  }
  await page.evaluate(() => document.querySelector('#toggle').click());
  await page.waitForFunction(() => document.querySelector('#disabled').textContent === 'true');
  const disabled = await page.evaluate(() => ({
    trigger: document.querySelector('[aria-label="选择关联档案"]').disabled,
    clear: document.querySelector('[aria-label="清除选择"]').disabled,
    popover: Boolean(document.querySelector('.picker-popover')),
    value: document.querySelector('#value').textContent,
  }));
  assert.deepEqual(disabled, { trigger:true, clear:true, popover:false, value:'one' });
  await page.evaluate(() => document.querySelector('[aria-label="清除选择"]').click());
  assert.equal(await page.evaluate(() => document.querySelector('#value').textContent), 'one');
  await page.evaluate(() => document.querySelector('#toggle').click());
  await page.waitForFunction(() => document.querySelector('.picker-option'));
  await page.evaluate(() => document.querySelector('.picker-option').click());
  await page.waitForFunction(() => document.querySelector('#value').textContent === (location.search ? 'one,two' : 'two'));
  await page.evaluate(() => document.querySelector('[aria-label="清除选择"]').click());
  await page.waitForFunction(() => document.querySelector('#value').textContent === '');
  checks.push({multiple, disabled, selectionAndClearAfterEnable:'passed'});
}
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness/results/picker-dom.json', JSON.stringify({at:new Date().toISOString(), checks},null,2));
console.log(JSON.stringify(checks));
