import fs from 'node:fs/promises';
const out = 'C:/Users/AZP-G0568/.codex/worktrees/ais-provider-transfer-layout/aiservice-src/.scratch/provider-transfer-layout';
const task = await useTaskSpace('provider-transfer-layout-20261217');
const page = task.page('p1');
const report = [];
const navigate = async (mode = '') => {
  await page.goto('http://127.0.0.1:5296/?mode=' + mode);
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.trim() === '转派'));
};
const open = async i => {
  await page.evaluate(index => [...document.querySelectorAll('button')].filter(x => x.textContent.trim() === '转派')[index].click(), i);
  await page.waitForFunction(() => !!document.querySelector('[role=dialog]'));
};
const button = async text => {
  await page.evaluate(t => {
    const el = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === t);
    if (!el || el.disabled) throw Error('button unavailable: ' + t);
    el.click();
  }, text);
};
const choose = async label => {
  await page.waitForFunction(l => !!document.querySelector('[aria-label="' + l + '"]'), label);
  await page.evaluate(l => document.querySelector('[aria-label="' + l + '"]').click(), label);
  await page.waitForFunction(() => !!document.querySelector('[role=option][data-state=unchecked]'));
  await page.evaluate(() => {
    const option = [...document.querySelectorAll('[role=option]')].find(el => el.textContent.includes('新的服务商'));
    option.click();
  });
  await page.waitForFunction(() => !document.querySelector('[role=listbox]'));
};
const bounds = async () => page.evaluate(() => {
  const dialog = document.querySelector('[role=dialog]');
  const box = dialog.getBoundingClientRect();
  const triggers = [...dialog.querySelectorAll('[data-slot=select-trigger]')];
  const controls = [...dialog.querySelectorAll('button')];
  const r = {
    width: innerWidth, dialog: { x: box.x, y: box.y, width: box.width, height: box.height },
    withinViewport: box.x >= 0 && box.y >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1,
    noOverflow: dialog.scrollWidth <= dialog.clientWidth + 1,
    fullWidthFields: triggers.every(el => el.getBoundingClientRect().width >= box.width - 52),
    buttonsInside: controls.every(el => {
      const b = el.getBoundingClientRect();
      return b.left >= box.left && b.right <= box.right + 1 && b.top >= box.top && b.bottom <= box.bottom + 1;
    }),
  };
  if (!r.withinViewport || !r.noOverflow || !r.fullWidthFields || !r.buttonsInside) throw Error(JSON.stringify(r));
  return r;
});
try {
  for (const width of [360, 390, 1440]) {
    await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
    for (let index = 0; index < 3; index++) {
      await navigate();
      await open(index);
      if (index === 0) { await choose('施工服务商单位'); await choose('施工实际执行人员'); }
      if (index === 1) await choose('新的内部调试服务商');
      if (index === 2) await choose('协助调试服务商');
      report.push({ step: 'layout-filled', index, ...await bounds() });
      await page.screenshot({ path: out + '/dialog-' + width + '-' + index + '.png' });
      await button('取消');
      await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
      const zero = await page.evaluate(() => !window.calls.some(x => x.method !== 'GET') && window.refreshed === 0);
      if (!zero) throw Error('cancel performed write or refresh');
    }
  }
  for (let index = 0; index < 3; index++) {
    await navigate(); await open(index);
    if (index === 0) { await choose('施工服务商单位'); await choose('施工实际执行人员'); }
    if (index === 1) await choose('新的内部调试服务商');
    if (index === 2) await choose('协助调试服务商');
    await button(['确认转派并推送', '确认内部转派并推送', '确认指派并推送'][index]);
    await page.waitForFunction(() => !document.querySelector('[role=dialog]') && window.refreshed === 1);
    const writes = await page.evaluate(() => window.calls.filter(x => x.method !== 'GET'));
    if (writes.length !== 1 || writes[0].body.staffId !== 'new' || writes[0].body.revision !== [7, 8, 9][index])
      throw Error('wrong submit ' + JSON.stringify(writes));
    report.push({ step: 'submit', index, writes });
  }
  await navigate(); await open(1);
  await page.waitForFunction(() => !!document.querySelector('[aria-label="新的内部调试服务商"]'));
  await button('外部转派');
  if (await page.evaluate(() => window.calls.some(x => x.method !== 'GET'))) throw Error('external preview wrote');
  report.push({ step: 'external-layout', ...await bounds() });
  await button('确认发送施工组');
  await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
  const external = await page.evaluate(() => window.calls.filter(x => x.method !== 'GET'));
  if (external.length !== 1 || !external[0].url.endsWith('/external') || external[0].body.staffId) throw Error('external mismatch');
  report.push({ step: 'external-submit', external });
  await navigate('blocked'); await open(0);
  if (!(await page.evaluate(() => document.body.textContent.includes('当前不在施工节点') && !document.querySelector('[role=dialog] [data-slot=select-trigger]') && window.calls.length === 0)))
    throw Error('blocked construction gate');
  await button('取消');
  report.push({ step: 'construction-blocked-visible-no-request', passed: true });
  await navigate('none');
  if (!(await page.evaluate(() => !document.body.textContent.includes('施工服务商') && [...document.querySelectorAll('button')].filter(x => x.textContent.trim() === '转派').length === 2)))
    throw Error('no-construction visibility');
  report.push({ step: 'no-construction-hidden', passed: true });
  await navigate('denied'); await open(2);
  await page.waitForFunction(() => document.body.textContent.includes('当前状态不可指派'));
  if (await page.evaluate(() => !![...document.querySelectorAll('button')].find(x => x.textContent === '确认指派并推送')))
    throw Error('unauthorized submit');
  await button('取消');
  report.push({ step: 'assist-permission', passed: true });
  await navigate('conflict'); await open(2); await choose('协助调试服务商');
  await button('确认指派并推送');
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent === '确认指派并推送' && !x.disabled));
  if (!(await page.evaluate(() => !!document.querySelector('[role=dialog]') && window.refreshed === 0 && window.calls.filter(x => x.method === 'POST').length === 1)))
    throw Error('409 should retain input');
  await button('取消');
  report.push({ step: 'conflict-retains-form', passed: true });
  await fs.writeFile(out + '/dom-results.json', JSON.stringify({ passed: true, report }, null, 2));
  console.log(JSON.stringify({ passed: true, checks: report.length, widths: [360, 390, 1440] }));
} catch (error) {
  await fs.writeFile(out + '/dom-results.json', JSON.stringify({ passed: false, report, error: String(error) }, null, 2));
  console.log(await page.snapshot());
  throw error;
}
