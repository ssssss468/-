const fs = await import('node:fs/promises');
const task = await useTaskSpace('delivery-create-fields-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('隔离合同')).click());
await page.waitForFunction(() => !document.querySelector('input[placeholder="输入合同号或名称"]'));
await page.evaluate(() => {
  const set = (selector, value) => {
    const input = document.querySelector(selector);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('input[aria-label="服务地址"]', '广东省佛山市禅城区祖庙街道隔离地址');
  set('input[name="values.parkingContact"]', '隔离联系人');
  set('input[name="values.parkingContactPhone"]', '00000000000');
});
await page.waitForFunction(() => document.body.innerText.includes('隔离负责人'));
const result = await page.evaluate(async () => {
  const before = await fetch('/__evidence').then(response => response.json());
  const count = evidence => evidence.requests.filter(request => request.method === 'POST' && request.url.endsWith('/tickets/delivery')).length;
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 150));
  const emptyBlocked = document.body.innerText.includes('请填写运营方/管理方');
  const input = document.querySelector('input[name="values.operatorInfo"]');
  const set = value => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  set('   ');
  await new Promise(resolve => setTimeout(resolve, 80));
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 150));
  const blocked = await fetch('/__evidence').then(response => response.json());
  const whitespaceBlocked = count(before) === count(blocked);
  set('  隔离运营管理单位  ');
  await new Promise(resolve => setTimeout(resolve, 100));
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 350));
  const after = await fetch('/__evidence').then(response => response.json());
  return { emptyBlocked, whitespaceBlocked, projectAbsent: !document.body.innerText.includes('项目名称'),
    submitted: count(after) === count(before) + 1, stored: after.document.values.operatorInfo,
    contactPreserved: after.document.values.parkingContact === '隔离联系人', maxLength: input.maxLength,
    text: document.body.innerText };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/ui-pc-create.json', JSON.stringify(result, null, 2));
console.log(result);
await page.goto('http://127.0.0.1:5239/edit');
await page.waitForFunction(() => Boolean(document.querySelector('input[name="operatorInfo"]')));
console.log(await page.snapshot({ scope: 'full_page' }));
