const task = await createTaskSpace("readiness-subsystem-18");
const page = task.page("p1");
await page.goto("http://127.0.0.1:18876");
await page.waitForFunction(() => document.querySelector('[aria-label="软件系统"]'));
console.log(await page.snapshot());
