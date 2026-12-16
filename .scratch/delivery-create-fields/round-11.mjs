const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => {
  const frameDocument = document.querySelector('#mobile').contentDocument;
  [...frameDocument.querySelectorAll('button')].find(button => button.innerText === '查看工单').click();
});
const results = {
  h5Reopen: await page.evaluate(() => {
    const frameDocument = document.querySelector('#mobile').contentDocument;
    const text = frameDocument.querySelector('#dtBody').innerText;
    return { pass: text.includes('运营方/管理方') && text.includes('手机隔离运营管理单位'), text };
  }),
};
for (const route of ['work', 'provider']) {
  await page.goto('http://127.0.0.1:5239/' + route);
  await page.waitForFunction(() => document.body.innerText.includes('手机隔离运营管理单位'));
  results[route] = await page.evaluate(() => ({
    pass: document.body.innerText.includes('运营方/管理方'), text: document.body.innerText,
  }));
}
results.evidence = await page.evaluate(() => fetch('/__evidence').then(response => response.json()));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-details.json', JSON.stringify(results, null, 2));
console.log({ h5Reopen: results.h5Reopen.pass, work: results.work.pass, provider: results.provider.pass });
