const task = await createTaskSpace('grid-association-on-create-20261216');
const page = task.page('p1');
await fetch('http://127.0.0.1:5194/qa/control', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reset: true }) });
await page.goto('http://127.0.0.1:5194/delivery/associate/isolated-grid');
await page.waitForFunction(() => document.body.innerText.includes('关联项目和子系统'));
console.log(await page.snapshot());
