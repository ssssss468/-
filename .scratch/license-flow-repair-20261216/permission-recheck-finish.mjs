const fs = await import('node:fs/promises');
const task = await useTaskSpace('ais-license-repair-20261216');
const page = task.page('p1');
const text = await page.evaluate(() => document.body.innerText);
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/permission-review-recheck.json', JSON.stringify({at:new Date().toISOString(),text},null,2));
await task.finish({keep:[]});
