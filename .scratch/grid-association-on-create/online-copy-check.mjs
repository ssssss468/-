import fs from 'node:fs/promises';
const task = await useTaskSpace('grid-association-on-create-20261216');
const page = await task.newPage();
await page.goto('https://www.workbuddy.cn/space/d/XIXaudNpRokHd7sZFkA2Gs');
const state = await page.evaluate(() => ({
  url: location.href,
  title: document.title,
  loginRequired: /login|sign.?in/i.test(location.href) || /登录|扫码登录/.test(document.body.innerText),
  editable: Boolean(document.querySelector('[contenteditable="true"]')),
}));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/online-copy.json',
  JSON.stringify({ at: new Date().toISOString(), ...state, synced: false, writes: 0 }, null, 2));
console.log(state);
await page.close();
