const task = await createTaskSpace("debug-card-http-qa-20261216");
const page = task.page("p1");
await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?category=debugging&task=debugging&status=403");
await page.waitForFunction(() => document.body.textContent.includes("未获分配") || document.querySelector("[data-global-error]"));
console.log(await page.snapshot());
console.log(await page.evaluate(async () => ({body:document.body.innerText,errors:window.qa.renderErrors,matrix:await window.qa.runMatrix()})));
