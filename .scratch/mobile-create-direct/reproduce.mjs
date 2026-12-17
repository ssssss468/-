const entries = await listTaskSpaces();
const task = entries.some(entry => entry.name === 'mobile-create-direct')
  ? await useTaskSpace('mobile-create-direct') : await createTaskSpace('mobile-create-direct');
const page = task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await page.goto('http://127.0.0.1:5393/app/app_17m3k7g91jy/delivery/m/start');
await page.waitForFunction(() => !!document.querySelector('a[href$="/delivery/m/create"]'));
await page.evaluate(() => document.querySelector('a[href$="/delivery/m/create"]').click());
await page.waitForFunction(() => !!document.querySelector('iframe')?.contentDocument?.getElementById('listStatus'));
const state = await page.evaluate(() => {
  const doc = document.querySelector('iframe').contentDocument;
  return { listVisible: doc.getElementById('viewList').getBoundingClientRect().height > 0,
    cardVisible: doc.getElementById('cardCreate').getBoundingClientRect().height > 0,
    text: doc.body.innerText, createEntry: doc.body.dataset.clientCreate };
});
console.log(state);
if (state.listVisible || state.cardVisible) throw Error('Create link displays a second create card while context is pending');
