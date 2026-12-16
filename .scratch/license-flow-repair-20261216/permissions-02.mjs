const task = await useTaskSpace("ais-license-repair-20261216");
const page = task.page("p1");
await page.goto("https://open.feishu.cn/app/cli_a576adb79db8500b/version");
console.log(await page.evaluate(() => document.body.innerText.slice(0, 6500)));
