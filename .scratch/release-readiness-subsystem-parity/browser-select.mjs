const task = await useTaskSpace("readiness-subsystem-18");
const page = task.page("p1");
await page.evaluate(() => {
  document.querySelector('button[aria-label="软件系统"]').dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Enter', bubbles: true, cancelable: true,
  }));
});
console.log(await page.snapshot());
