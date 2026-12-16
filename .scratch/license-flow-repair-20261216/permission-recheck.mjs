const fs = await import('node:fs/promises');
const task = await createTaskSpace('ais-license-repair-20261216');
const page = task.page('p1');
await page.goto('https://open.feishu.cn/app/cli_a576adb79db8500b/version/7719746402339523785');
const text = await page.evaluate(() => document.body.innerText);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/permission-review-recheck.json', JSON.stringify({at:new Date().toISOString(),text},null,2));
console.log(text);
