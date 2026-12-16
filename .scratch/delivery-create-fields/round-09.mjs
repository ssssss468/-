const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
const result = await page.evaluate(async () => {
  const frameWindow = document.querySelector('#mobile').contentWindow;
  const frameDocument = frameWindow.document;
  for (const [id, value] of [['fContact', '隔离联系人'], ['fContactPhone', '00000000000']]) {
    const input = frameDocument.getElementById(id);
    input.value = value;
    input.dispatchEvent(new frameWindow.Event('input', { bubbles: true }));
  }
  const read = () => fetch('/__evidence').then(response => response.json());
  const count = evidence => evidence.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length;
  const before = await read();
  const input = frameDocument.querySelector('#fOperator');
  const attempts = [];
  for (const value of ['', '   ', '  手机隔离运营管理单位  ']) {
    input.value = value;
    input.dispatchEvent(new frameWindow.Event('input', { bubbles: true }));
    frameDocument.querySelector('#btnSubmit').click();
    await new Promise(resolve => setTimeout(resolve, 250));
    const evidence = await read();
    attempts.push({ value, posts: count(evidence) - count(before), invalid: input.closest('.control').classList.contains('invalid') });
  }
  const after = await read();
  return { projectAbsent: !frameDocument.querySelector('#fProjectName'), attempts,
    stored: after.document.values.operatorInfo, maxLength: input.maxLength,
    success: frameDocument.querySelector('#successOverlay').classList.contains('show'),
    contactPreserved: after.document.values.parkingContact === '隔离联系人',
    buttons: [...frameDocument.querySelectorAll('button')].map(button => ({ id: button.id, text: button.innerText })) };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-h5-create.json', JSON.stringify(result, null, 2));
console.log(result);
