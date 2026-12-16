const task = await useTaskSpace("readiness-license-20261216");
const page = task.page("p1");
console.log(await page.evaluate(() => {
  document.body.dispatchEvent(new MouseEvent('mousedown', {bubbles:true}));
  document.getElementById('create_time').dispatchEvent(new FocusEvent('focusin', {bubbles:true}));
  document.getElementById('create_time').closest('.ant-picker').click();
  return document.querySelector('.ant-picker').outerHTML;
}));
console.log(await page.snapshot());
