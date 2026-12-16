import fs from 'node:fs/promises';

const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const task = await useTaskSpace('site-contact-operator-release-20261216');
const page = task.page('p1');
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
const url = await page.url();
const result = {
  at: new Date().toISOString(),
  url,
  synced: false,
  loginRequired: url.includes('/login'),
  title: await page.title(),
};
await fs.writeFile(dir + '/online-sync.json', JSON.stringify(result, null, 2));
console.log(result);
await task.finish({ keep: [] });
