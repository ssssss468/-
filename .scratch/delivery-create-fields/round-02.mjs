const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
console.log(await page.evaluate(() => {
  document.querySelector('button[aria-label="销售合同"]').click();
  return { projectAbsent: !document.body.innerText.includes('项目名称') };
}));
await page.waitForFunction(() => document.body.innerText.includes('隔离合同'));
console.log(await page.snapshot({ scope: 'full_page' }));
