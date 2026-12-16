import fs from 'node:fs/promises';

const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const release = JSON.parse(await fs.readFile(dir + '/release.json', 'utf8')).data;
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const id = '9f31c945-27e0-4de1-830e-d783c2b7fd72';
const task = await useTaskSpace('site-contact-operator-release-20261216');
const page = task.page('p1');
const result = { at: new Date().toISOString(), release, businessWrites: 0 };

await page.goto(base + '/delivery/m/home');
await page.waitForFunction(() => {
  const frame = document.querySelector('iframe[title="交付工单移动端"]');
  const button = frame?.contentDocument?.querySelector('#cardCreate');
  return Boolean(button) && !button.disabled;
}, undefined, { timeout: 30000 });
result.create = await page.evaluate(() => {
  const frame = document.querySelector('iframe[title="交付工单移动端"]');
  const frameDocument = frame.contentDocument;
  frameDocument.querySelector('#cardCreate').click();
  const text = frameDocument.body.innerText;
  return {
    contact: Boolean(frameDocument.querySelector('#fContact')),
    contactPhone: Boolean(frameDocument.querySelector('#fContactPhone')),
    operator: Boolean(frameDocument.querySelector('#fOperator')),
    newText: text.includes('现场联系人') && text.includes('现场联系人联系方式'),
    oldText: text.includes('车场联系人'),
    assets: [...frame.contentWindow.document.scripts].map(script => script.src).filter(Boolean),
    parentAssets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  };
});
result.create.pass = result.create.contact && result.create.contactPhone && !result.create.operator
  && result.create.newText && !result.create.oldText;
result.create.releaseMatches = result.create.parentAssets.some(url => url.includes('/' + release.commit_id + '/'));

await page.goto(base + '/delivery/m/work/' + id + '?category=debugging&view=info');
await page.waitForFunction(() => document.body.innerText.includes('现场联系人'), undefined, { timeout: 30000 });
result.detail = await page.evaluate(() => {
  const text = document.body.innerText;
  return {
    ticketVisible: text.includes('SC-202612-064'),
    newText: text.includes('现场联系人') && text.includes('现场联系人联系方式'),
    oldText: text.includes('车场联系人'),
    operator: text.includes('运营方/管理方'),
    excerpt: text.slice(0, 6000),
    assets: [...document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  };
});
result.detail.pass = result.detail.ticketVisible && result.detail.newText && !result.detail.oldText && result.detail.operator;
result.detail.releaseMatches = result.detail.assets.some(url => url.includes('/' + release.commit_id + '/'));

await fs.writeFile(dir + '/production-h5.json', JSON.stringify(result, null, 2));
console.log({
  createPass: result.create.pass,
  detailPass: result.detail.pass,
  releaseMatches: result.create.releaseMatches && result.detail.releaseMatches,
  create: { contact: result.create.contact, contactPhone: result.create.contactPhone, operator: result.create.operator, oldText: result.create.oldText },
  detail: { ticketVisible: result.detail.ticketVisible, newText: result.detail.newText, oldText: result.detail.oldText, operator: result.detail.operator },
  businessWrites: 0,
});
if (!result.create.pass || !result.detail.pass || !result.create.releaseMatches || !result.detail.releaseMatches) {
  throw Error('Production H5 verification failed');
}
