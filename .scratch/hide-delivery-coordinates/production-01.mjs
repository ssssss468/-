const fs = await import('node:fs/promises');
const task = await useTaskSpace('hide-delivery-coordinates-20261216');
const page = task.page('p1');
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/delivery');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText.includes('新建工单')));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText.includes('新建工单')).click());
await page.waitForFunction(() => Boolean(document.querySelector('input[name="values.operatorInfo"]')));
const result = { create: await page.evaluate(() => {
  const dialog = document.querySelector('[role="dialog"]');
  return { coordinateFieldAbsent: ![...dialog.querySelectorAll('p,label')].some(node => /^经纬度\s*\*?$/.test(node.textContent.trim())),
    operatorRequired: Boolean(dialog.querySelector('input[name="values.operatorInfo"][aria-required="true"]')),
    assets: [...document.scripts].map(script => script.src).filter(src => src.includes('/client/assets/index-')) };
}) };
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/tickets/d3fd654a-d01e-49b3-9f90-27a4edea3004');
await page.waitForFunction(() => Boolean(document.querySelector('[data-detail-field="经纬度"]')));
result.detail = await page.evaluate(() => ({
  coordinatesVisible: Boolean(document.querySelector('[data-detail-field="经纬度"]')),
  addressUnified: Boolean(document.querySelector('[data-detail-field="服务地址"]')),
  oldAddressAbsent: !document.querySelector('[data-detail-field="详细地址"]'),
  writes: false,
}));
await page.goto('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/provider-assignment/d3fd654a-d01e-49b3-9f90-27a4edea3004');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.innerText === '查看工单'));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.innerText === '查看工单').click());
await page.waitForFunction(() => Boolean(document.querySelector('[data-detail-field="经纬度"]')));
result.provider = await page.evaluate(() => ({ coordinatesVisible: Boolean(document.querySelector('[data-detail-field="经纬度"]')), writes: false }));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-hide-coordinates/aiservice-src/.scratch/hide-delivery-coordinates/production.json', JSON.stringify(result, null, 2));
console.log(result);
if (!result.create.coordinateFieldAbsent || !result.detail.coordinatesVisible || !result.provider.coordinatesVisible ||
  !result.create.assets.some(src => src.includes('1ed2b99d5b5ab5dba3c715d6745c6152711f2649'))) throw Error('Production verification failed');
