const fs = await import('node:fs/promises');
const task = await useTaskSpace('hide-delivery-coordinates-20261216');
const page = task.page('p1');
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText.includes('隔离合同')).click());
await page.waitForFunction(() => document.body.innerText.includes('隔离销售'));
await page.evaluate(() => {
  document.querySelector('button[aria-label="销售合同"]').click();
  for (const [selector, value] of [
    ['input[aria-label="服务地址"]', '广东省佛山市禅城区祖庙街道隔离地址'],
    ['input[name="values.parkingContact"]', '隔离联系人'],
    ['input[name="values.parkingContactPhone"]', '00000000000'],
    ['input[name="values.operatorInfo"]', '隔离运营管理单位'],
  ]) {
    const input = document.querySelector(selector);
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
await page.waitForFunction(() => document.body.innerText.includes('隔离负责人'));
const result = await page.evaluate(async () => {
  const noIndependentCoordinateField = ![...document.querySelectorAll('p,label')].some(node => /^经纬度\s*\*?$/.test(node.textContent.trim())) &&
    !document.querySelector('input[aria-label="经纬度"]');
  const recognizedCoordinatesVisible = document.body.innerText.includes('经度 113.1') && document.body.innerText.includes('纬度 23');
  document.querySelector('form').requestSubmit();
  await new Promise(resolve => setTimeout(resolve, 350));
  const evidence = await fetch('/__evidence').then(response => response.json());
  const request = evidence.requests.filter(request => request.url.endsWith('/tickets/delivery') && request.method === 'POST').at(-1);
  return { noIndependentCoordinateField, recognizedCoordinatesVisible, submitted: request?.status === 200,
    coordinates: { longitude: request?.data?.values.longitude, latitude: request?.data?.values.latitude },
    operatorRetained: request?.data?.values.operatorInfo === '隔离运营管理单位', boundary: 'isolated HTTP fixture' };
});
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-hide-coordinates/aiservice-src/.scratch/hide-delivery-coordinates/create-results.json', JSON.stringify(result, null, 2));
console.log(result);
if (!result.noIndependentCoordinateField || !result.submitted || result.coordinates.longitude !== 113.1 ||
  result.coordinates.latitude !== 23 || !result.operatorRetained) throw Error('Create coordinate regression');
