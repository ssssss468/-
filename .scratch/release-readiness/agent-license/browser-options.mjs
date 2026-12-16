const task = await useTaskSpace("readiness-license-20261216");
const page = task.page("p1");
await page.goto("http://127.0.0.1:18874");
await page.waitForFunction(() => window.licenseTest?.requests.length === 1);
console.log(await page.evaluate(() => {
  window.licenseTest.finish(0, 'Initial fixture');
  const input = document.getElementById('apply_type');
  input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  return [...document.querySelectorAll('input')].map(node => ({id:node.id,placeholder:node.placeholder}));
}));
console.log(await page.snapshot());
