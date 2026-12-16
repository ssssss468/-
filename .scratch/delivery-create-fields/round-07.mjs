const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#cardCreate').click());
console.log(await page.evaluate(() => {
  const window = document.querySelector('#mobile').contentWindow;
  window.document.querySelector('#fContract').click();
  const address = window.document.querySelector('#fAddress');
  address.value = '广东省佛山市禅城区祖庙街道隔离地址';
  address.dispatchEvent(new window.Event('input', { bubbles: true }));
  return { projectAbsent: !window.document.querySelector('#fProjectName'), text: window.document.body.innerText };
}));
await page.waitForFunction(() => document.querySelector('#mobile').contentDocument.querySelector('#sheetList').innerText.includes('隔离合同'));
console.log(await page.evaluate(() => document.querySelector('#mobile').contentDocument.querySelector('#sheetList').innerHTML));
