import fs from 'node:fs/promises';
const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create';
const task = await useTaskSpace('grid-association-on-create-20261216');
const page = task.page('p1');
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
await page.goto(base + '/delivery/associate/d0b3fa9c-8b1b-44e3-8852-13b11d64fdc5');
await page.waitForFunction(() => document.body.innerText.includes('SC-202612-065'));
const legacy = await page.evaluate(() => ({
  text: document.body.innerText, assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  hasProjectSelector: Boolean(document.querySelector('button[aria-label="项目档案项目名称"]')),
  hasGridCreate: document.body.innerText.includes('新建正式子系统'),
}));
await page.goto(base + '/delivery/provider-assignment/9f31c945-27e0-4de1-830e-d783c2b7fd72');
await page.waitForFunction(() => document.body.innerText.includes('SC-202612-064'));
const provider = await page.evaluate(() => ({
  text: document.body.innerText, assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
}));
await fs.writeFile(dir + '/production-browser.json', JSON.stringify({ at: new Date().toISOString(), legacy, provider, writes: 0, notifications: 0 }, null, 2));
console.log({ legacy: { hasProjectSelector: legacy.hasProjectSelector, hasGridCreate: legacy.hasGridCreate }, providerText: provider.text.slice(0, 160), assets: provider.assets });
