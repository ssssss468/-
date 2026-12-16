const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('[role="option"]')].find(element=>element.textContent.includes('隔离施工人员')).click());
await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
await page.evaluate(() => {
  const element=document.querySelector('#construction-checklist');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,'https://example.test/budget');
  element.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.evaluate(() => document.querySelector('button[aria-label="施工交底资料"]').click());
console.log(await page.snapshot({scope:'full_page'}));
