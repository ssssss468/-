const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
const result = await page.evaluate(async () => {
  const read = () => fetch('/__evidence').then(response => response.json());
  const before = await read();
  const input = document.querySelector('input[name="operatorInfo"]');
  const set = value => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('   ');
  await new Promise(resolve => setTimeout(resolve, 100));
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 180));
  const blocked = await read();
  const direct = await fetch('/api/delivery-migrated/delivery/isolated/fields', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ revision: before.document.revision, values: { ...before.document.values, operatorInfo: '' } }),
  });
  const rejected = await read();
  const errorShown = document.body.innerText.includes('请填写运营方/管理方');
  set('  补齐后的隔离管理方  ');
  await new Promise(resolve => setTimeout(resolve, 100));
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 500));
  const saved = await read();
  return { blankBlocked: blocked.document.revision === before.document.revision,
    errorShown, directStatus: direct.status, rejectedZeroWrite: rejected.document.revision === before.document.revision,
    saved: saved.document.values.operatorInfo, revision: saved.document.revision,
    revisionIncremented: saved.document.revision === before.document.revision + 1, logs: saved.logs, text: document.body.innerText };
});
await page.goto('http://127.0.0.1:5239/detail');
await page.waitForFunction(() => document.body.innerText.includes('补齐后的隔离管理方'));
result.reopened = await page.evaluate(() => ({ valueVisible: document.body.innerText.includes('补齐后的隔离管理方'),
  labelVisible: document.body.innerText.includes('运营方/管理方'), projectRetained: document.body.innerText.includes('项目名称') }));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-edit.json', JSON.stringify(result, null, 2));
console.log(result);
await page.goto('http://127.0.0.1:5239/mobile');
await page.waitForFunction(() => Boolean(document.querySelector('#mobile')?.contentDocument?.querySelector('#cardCreate')));
console.log(await page.evaluate(() => document.querySelector('#mobile').contentDocument.body.innerText));
