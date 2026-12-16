const fs = await import('node:fs/promises');
const task = await useTaskSpace('hide-delivery-coordinates-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('隔离合同')).click());
await page.waitForFunction(() => document.body.innerText.includes('无需施工'));
await page.evaluate(() => {
  document.querySelector('button[aria-label="销售合同"]').click();
  for (const [name, value] of [
    ['values.serviceAddress', '广东省佛山市禅城区祖庙街道隔离地址'],
    ['values.parkingContact', '隔离联系人'], ['values.parkingContactPhone', '00000000000'],
    ['values.operatorInfo', '隔离管理单位'],
  ]) {
    const input = document.querySelector(`input[name="${name}"]`);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
await page.waitForFunction(() => document.body.innerText.includes('隔离负责人'));
const result = {
  create: await page.evaluate(async () => {
    const absent = !/经纬度|经度|纬度/.test(document.body.innerText);
    document.querySelector('form').requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 350));
    const evidence = await fetch('/__evidence').then(response => response.json());
    const request = evidence.requests.find(request => request.url.endsWith('/tickets/delivery') && request.method === 'POST');
    return { absent, submitted: request?.status === 200, coordinates: { longitude: request?.data?.values.longitude, latitude: request?.data?.values.latitude } };
  }),
};
await page.goto('http://127.0.0.1:5239/edit');
await page.waitForFunction(() => Boolean(document.querySelector('input[name="operatorInfo"]')));
result.edit = await page.evaluate(async () => {
  const absent = !/经纬度|经度|纬度/.test(document.body.innerText);
  const input = document.querySelector('input[name="operatorInfo"]');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '隔离编辑管理单位');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(resolve => setTimeout(resolve, 80));
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 400));
  const evidence = await fetch('/__evidence').then(response => response.json());
  const request = evidence.requests.filter(request => request.method === 'PUT').at(-1);
  return { absent, saved: request?.status === 200, revision: evidence.document.revision,
    coordinates: { longitude: request?.data?.values.longitude, latitude: request?.data?.values.latitude } };
});
for (const route of ['detail', 'provider', 'work']) {
  await page.goto('http://127.0.0.1:5239/' + route);
  await page.waitForFunction(() => document.body.innerText.includes('隔离编辑管理单位'));
  result[route] = await page.evaluate(() => ({
    absent: !/经纬度|经度|纬度/.test(document.body.innerText),
    managerPresent: document.body.innerText.includes('项目负责人'),
    addressPresent: document.body.innerText.includes('广东省佛山市禅城区祖庙街道隔离地址'),
  }));
}
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-hide-coordinates/aiservice-src/.scratch/hide-delivery-coordinates/pc-results.json', JSON.stringify(result, null, 2));
console.log(result);
if (!result.create.absent || !result.create.submitted || !result.edit.saved || !result.edit.absent ||
  result.create.coordinates.longitude !== 113.1 || result.edit.coordinates.latitude !== 23 ||
  !['detail', 'provider', 'work'].every(route => result[route].absent)) throw Error('Coordinates regression');
await page.goto('http://127.0.0.1:5239/mobile');
await page.waitForFunction(() => Boolean(document.querySelector('#mobile')?.contentDocument?.querySelector('#cardCreate')));
console.log(await page.evaluate(() => document.querySelector('#mobile').contentDocument.body.innerText));
