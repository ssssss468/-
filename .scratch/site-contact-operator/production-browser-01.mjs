import fs from 'node:fs/promises';

const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const release = JSON.parse(await fs.readFile(dir + '/release.json', 'utf8')).data;
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const task = await createTaskSpace('site-contact-operator-release-20261216');
const page = task.page('p1');

await page.goto(base + '/delivery/tickets/delivery');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText.includes('新建工单')));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText.includes('新建工单')).click());
await page.waitForFunction(() => Boolean(document.querySelector('input[name="values.parkingContact"]')));
const create = await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  return {
    labels: [...dialog.querySelectorAll('label')].map(label => label.innerText.trim()),
    text: dialog.innerText,
    contactInput: Boolean(dialog.querySelector('input[name="values.parkingContact"]')),
    contactPhoneInput: Boolean(dialog.querySelector('input[name="values.parkingContactPhone"]')),
    operatorInput: Boolean(dialog.querySelector('input[name="values.operatorInfo"]')),
    assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  };
});
create.pass = create.contactInput && create.contactPhoneInput && !create.operatorInput
  && create.text.includes('现场联系人') && create.text.includes('现场联系人联系方式')
  && !create.text.includes('车场联系人') && !create.text.includes('运营方/管理方');
create.releaseMatches = create.assets.some(url => url.includes('/' + release.commit_id + '/'));

await page.goto(base + '/delivery/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72');
await page.waitForFunction(() => Boolean(document.querySelector('[data-detail-field="现场联系人"]')), undefined, { timeout: 30000 });
const detail = await page.evaluate(() => ({
  ticketVisible: document.body.innerText.includes('SC-202612-064'),
  fields: [...document.querySelectorAll('[data-detail-field]')].map(field => ({
    label: field.getAttribute('data-detail-field'),
    value: field.querySelector('dd')?.innerText.trim() ?? '',
  })),
  assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
}));
detail.pass = detail.ticketVisible
  && detail.fields.some(field => field.label === '现场联系人')
  && detail.fields.some(field => field.label === '现场联系人联系方式')
  && detail.fields.some(field => field.label === '运营方/管理方')
  && !detail.fields.some(field => field.label === '车场联系人')
  && !detail.fields.some(field => field.label === '车场联系人联系方式');
detail.releaseMatches = detail.assets.some(url => url.includes('/' + release.commit_id + '/'));

const result = {
  at: new Date().toISOString(),
  release,
  create,
  detail,
  businessWrites: 0,
};
await fs.writeFile(dir + '/production-pc.json', JSON.stringify(result, null, 2));
console.log({
  createPass: create.pass,
  detailPass: detail.pass,
  releaseMatches: create.releaseMatches && detail.releaseMatches,
  createLabels: create.labels,
  detailFields: detail.fields.filter(field => ['现场联系人', '现场联系人联系方式', '运营方/管理方'].includes(field.label)),
  businessWrites: 0,
});
if (!create.pass || !detail.pass || !create.releaseMatches || !detail.releaseMatches) {
  throw Error('Production PC verification failed');
}
