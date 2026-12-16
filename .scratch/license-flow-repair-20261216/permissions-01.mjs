const task = await createTaskSpace("ais-license-repair-20261216");
const page = task.page("p1");
await page.goto("https://open.feishu.cn/app/cli_a576adb79db8500b/auth");
console.log(await page.snapshot());
