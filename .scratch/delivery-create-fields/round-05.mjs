const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => document.querySelector('button[aria-label="销售合同"]').click());
await page.evaluate(() => {
  for (const [selector, value] of [
    ['input[aria-label="服务地址"]', '广东省佛山市禅城区祖庙街道隔离地址'],
    ['input[name="values.parkingContact"]', '隔离联系人'],
    ['input[name="values.parkingContactPhone"]', '00000000000'],
  ]) {
    const input = document.querySelector(selector);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
await page.waitForFunction(() => document.body.innerText.includes('隔离负责人'));
const result = await page.evaluate(async () => {
  const read = () => fetch('/__evidence').then(response => response.json());
  const count = evidence => evidence.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length;
  const before = await read();
  const input = document.querySelector('input[name="values.operatorInfo"]');
  const set = value => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const attempts = [];
  for (const value of ['', '   ', '  隔离运营管理单位  ']) {
    set(value);
    await new Promise(resolve => setTimeout(resolve, 100));
    document.querySelector('form').requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 250));
    const evidence = await read();
    attempts.push({ value, posts: count(evidence) - count(before),
      error: document.body.innerText.includes('请填写运营方/管理方') });
  }
  const after = await read();
  return { projectAbsent: !document.body.innerText.includes('项目名称'), attempts,
    stored: after.document.values.operatorInfo, contactPreserved: after.document.values.parkingContact === '隔离联系人',
    maxLength: input.maxLength, text: document.body.innerText };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-pc-create.json', JSON.stringify(result, null, 2));
console.log(result);
await page.goto('http://127.0.0.1:5239/edit');
await page.waitForFunction(() => Boolean(document.querySelector('input[name="operatorInfo"]')));
console.log(await page.snapshot({ scope: 'full_page' }));
