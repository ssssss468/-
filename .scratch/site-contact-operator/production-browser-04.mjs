import fs from 'node:fs/promises';

const dir = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const release = JSON.parse(await fs.readFile(dir + '/release.json', 'utf8')).data;
const base = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const id = '9f31c945-27e0-4de1-830e-d783c2b7fd72';
const task = await useTaskSpace('site-contact-operator-release-20261216');
const page = task.page('p1');
await page.goto(base + '/delivery/m/work/' + id + '?category=debugging&task=debugging');
await page.waitForFunction(() => document.body.innerText.includes('由当前调试服务商填写'), undefined, { timeout: 30000 });
const result = await page.evaluate(async () => {
  const section = document.querySelector('section[aria-label="运营方/管理方"]');
  const input = section.querySelector('input');
  const save = [...section.querySelectorAll('button')].find(button => button.innerText.includes('保存运营方'));
  const response = await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/debugging/tickets/9f31c945-27e0-4de1-830e-d783c2b7fd72', {
    headers: { 'x-suda-csrf-token': window.csrfToken },
    signal: AbortSignal.timeout(30000),
  });
  const responseDocument = await response.json();
  return {
    url: location.href,
    ticketVisible: window.document.body.innerText.includes('SC-202612-064'),
    operatorSection: section.innerText,
    inputPresent: Boolean(input),
    inputValue: input?.value ?? null,
    inputDisabled: input?.disabled ?? null,
    inputMaxLength: input?.maxLength ?? null,
    saveDisabled: save?.disabled ?? null,
    savePresent: Boolean(save),
    contactText: window.document.body.innerText.includes('现场联系人') && window.document.body.innerText.includes('现场联系人联系方式'),
    oldContactText: window.document.body.innerText.includes('车场联系人'),
    api: {
      httpStatus: response.status,
      revision: responseDocument.revision,
      currentNode: responseDocument.currentNode,
      taskStatus: responseDocument.status,
      canEdit: responseDocument.canEdit,
      operatorInfo: responseDocument.fields?.values?.operatorInfo ?? null,
      parkingContact: responseDocument.fields?.values?.parkingContact ?? null,
      parkingContactPhone: responseDocument.fields?.values?.parkingContactPhone ?? null,
    },
    assets: [...window.document.scripts].map(script => script.src).filter(url => url.includes('/client/assets/')),
  };
});
result.at = new Date().toISOString();
result.release = release;
result.businessWrites = 0;
result.pass = result.ticketVisible && result.inputPresent && result.savePresent && result.saveDisabled
  && result.api.httpStatus === 200
  && result.api.operatorInfo === result.inputValue;
result.releaseMatches = result.assets.some(url => url.includes('/' + release.commit_id + '/'));
result.note = '执行页默认收起工单资料，联系人的完整资料展示在production-h5.json单独验证；本页未修改输入或点击保存。';
await fs.writeFile(dir + '/production-debugging.json', JSON.stringify(result, null, 2));
console.log({
  pass: result.pass,
  releaseMatches: result.releaseMatches,
  inputPresent: result.inputPresent,
  inputValue: result.inputValue,
  saveDisabled: result.saveDisabled,
  api: result.api,
  contactText: result.contactText,
  oldContactText: result.oldContactText,
  businessWrites: 0,
});
if (!result.pass || !result.releaseMatches) throw Error('Production debugging verification failed');
