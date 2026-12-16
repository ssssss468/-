import fs from 'node:fs/promises';

const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const release = JSON.parse(await fs.readFile(dir + '/release.json', 'utf8')).data;
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const id = '9f31c945-27e0-4de1-830e-d783c2b7fd72';
const task = await useTaskSpace('site-contact-operator-release-20261216');
const page = task.page('p1');
const result = { at: new Date().toISOString(), release, businessWrites: 0 };

await page.goto(base + '/delivery/provider-assignment/' + id);
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText.trim() === '查看工单'), undefined, { timeout: 30000 });
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText.trim() === '查看工单').click());
await page.waitForFunction(() => Boolean(document.querySelector('[data-detail-field="现场联系人"]')), undefined, { timeout: 30000 });
result.provider = await page.evaluate(() => ({
  fields: [...document.querySelectorAll('[data-detail-field]')].map(field => ({
    label: field.getAttribute('data-detail-field'),
    value: field.querySelector('dd')?.innerText.trim() ?? '',
  })),
  assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
}));
result.provider.pass = result.provider.fields.some(field => field.label === '现场联系人')
  && result.provider.fields.some(field => field.label === '现场联系人联系方式')
  && result.provider.fields.some(field => field.label === '运营方/管理方')
  && !result.provider.fields.some(field => field.label.startsWith('车场联系人'));
result.provider.releaseMatches = result.provider.assets.some(url => url.includes('/' + release.commit_id + '/'));

await page.goto(base + '/delivery/associate/' + id);
await page.waitForFunction(() => document.body.innerText.includes('现场联系人') || document.body.innerText.includes('无权') || document.body.innerText.includes('失败'), undefined, { timeout: 30000 });
result.association = await page.evaluate(() => ({
  text: document.body.innerText,
  fields: [...document.querySelectorAll('[data-detail-field]')].map(field => ({
    label: field.getAttribute('data-detail-field'),
    value: field.querySelector('dd')?.innerText.trim() ?? '',
  })),
  assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
}));
result.association.pass = result.association.text.includes('现场联系人')
  && result.association.text.includes('运营方/管理方')
  && !result.association.text.includes('车场联系人');
result.association.note = '项目关联页以合并文本展示现场联系人及联系方式，沿用原布局，不使用data-detail-field。';
result.association.releaseMatches = result.association.assets.some(url => url.includes('/' + release.commit_id + '/'));

await fs.writeFile(dir + '/production-shared-views.json', JSON.stringify(result, null, 2));
console.log({
  providerPass: result.provider.pass,
  associationPass: result.association.pass,
  releaseMatches: result.provider.releaseMatches && result.association.releaseMatches,
  providerFields: result.provider.fields.filter(field => ['现场联系人', '现场联系人联系方式', '运营方/管理方'].includes(field.label)),
  associationFields: result.association.fields.filter(field => ['现场联系人', '现场联系人联系方式', '运营方/管理方'].includes(field.label)),
  businessWrites: 0,
});
if (!result.provider.pass || !result.association.pass || !result.provider.releaseMatches || !result.association.releaseMatches) {
  throw Error('Production shared views verification failed');
}
