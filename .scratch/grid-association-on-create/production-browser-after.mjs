import fs from 'node:fs/promises';
const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create';
const release = JSON.parse(await fs.readFile(dir + '/release.json', 'utf8')).data;
if (release.status !== 'finished') throw Error('发布尚未完成，不开始线上验收');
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
if (!legacy.hasProjectSelector || legacy.hasGridCreate) throw Error('旧群任务发生不预期迁移');
if (!legacy.assets.some(url => url.includes(release.commit_id))) throw Error('关联页版本与release不符');
await page.goto(base + '/delivery/provider-assignment/9f31c945-27e0-4de1-830e-d783c2b7fd72');
await page.waitForFunction(() => document.body.innerText.includes('SC-202612-064'));
const provider = await page.evaluate(() => ({
  text: document.body.innerText, assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  labels: [...document.querySelectorAll('label')].map(label => label.innerText),
}));
if (!provider.assets.some(url => url.includes(release.commit_id))) throw Error('派单页版本与release不符');
if (!provider.text.includes('确认施工服务商') || provider.text.includes('调试服务商：') || provider.text.includes('调试交底资料：')) {
  throw Error('施工派单完成态仍有调试填写或回显残留');
}
await fs.writeFile(dir + '/production-browser-after.json',
  JSON.stringify({ at: new Date().toISOString(), release, legacy, provider, writes: 0, notifications: 0 }, null, 2));
console.log({ release: release.release_id, exactVersion: true, legacyTaskPreserved: true, constructionOnlyCompletion: true, writes: 0 });
