const task = await useTaskSpace('manager-address-order-20261216');
const page = task.page('p1');
await page.goto('http://127.0.0.1:5297');
for (const width of [1200, 390]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const result = await page.evaluate(() => [...document.querySelectorAll('article')].map(article => {
    const labels = [...article.querySelectorAll('p,dt,.lab,label')];
    const address = labels.find(node => /^(服务地址|详细地址)\s*\*?$/.test(node.textContent.trim().replace(/\*/g, '').trim()));
    const manager = labels.find(node => /^项目负责人\s*\*?$/.test(node.textContent.trim().replace(/\*/g, '').trim()));
    const first = address?.getBoundingClientRect();
    const next = manager?.getBoundingClientRect();
    return { name: article.dataset.case, addressTop: first?.top, managerTop: next?.top, below: !!first && !!next && next.top > first.bottom };
  }));
  if (result.length !== 11 || result.some(item => !item.below)) throw new Error(JSON.stringify({ width, result }));
  console.log({ width, pass: result.length });
}
console.log(await page.snapshot({ scope: 'full_page' }));
