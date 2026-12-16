const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#sheetList .opt').click());
await page.waitForFunction(() => document.querySelector('#mobile').contentDocument.querySelector('#fManager').innerText.includes('隔离负责人'));
const result = await page.evaluate(async () => {
  const window = document.querySelector('#mobile').contentWindow;
  const document = window.document;
  for (const [id, value] of [['fContact', '隔离联系人'], ['fContactPhone', '00000000000']]) {
    const input = document.getElementById(id);
    input.value = value;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  }
  const read = () => fetch('/__evidence').then(response => response.json());
  const count = evidence => evidence.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length;
  const before = await read();
  const input = document.querySelector('#fOperator');
  const attempts = [];
  for (const value of ['', '   ', '  手机隔离运营管理单位  ']) {
    input.value = value;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    document.querySelector('#btnSubmit').click();
    await new Promise(resolve => setTimeout(resolve, 250));
    const evidence = await read();
    attempts.push({ value, posts: count(evidence) - count(before), invalid: input.closest('.control').classList.contains('invalid') });
  }
  const after = await read();
  return { projectAbsent: !document.querySelector('#fProjectName'), attempts,
    stored: after.document.values.operatorInfo, maxLength: input.maxLength,
    success: document.querySelector('#successOverlay').classList.contains('show'),
    contactPreserved: after.document.values.parkingContact === '隔离联系人',
    buttons: [...document.querySelectorAll('button')].map(button => ({ id: button.id, text: button.innerText })) };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-h5-create.json', JSON.stringify(result, null, 2));
console.log(result);
