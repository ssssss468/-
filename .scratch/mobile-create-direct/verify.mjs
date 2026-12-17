import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('mobile-create-direct'), page = task.page('p1');
const origin = 'http://127.0.0.1:5393', base = origin + '/app/app_17m3k7g91jy';
const checks = [];
async function mode(value, reset = false) {
  const response = await fetch(origin + '/__qa?mode=' + value + (reset ? '&reset=1' : ''));
  return response.json();
}
async function state() {
  return page.evaluate(() => {
    const doc = document.querySelector('iframe')?.contentDocument;
    const visible = id => (doc?.getElementById(id)?.getBoundingClientRect().height || 0) > 0;
    return { list: visible('viewList'), card: visible('cardCreate'), form: visible('viewForm'),
      gate: visible('createEntryGate'), status: doc?.getElementById('createEntryStatus')?.textContent,
      retry: visible('btnRetryCreateEntry'), overflow: doc?.documentElement.scrollWidth > innerWidth,
      formWidth: doc?.getElementById('ticketForm')?.getBoundingClientRect().width };
  });
}
await mode('manager', true);
await page.goto(base + '/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('viewForm')?.style.display === '');
let current = await state();
assert.equal(current.form, true); assert.equal(current.list, false); assert.equal(current.gate, false);
let network = await (await fetch(origin + '/__qa')).json();
assert(!network.requests.some(request => request.path.endsWith('/tickets')));
checks.push('权限返回后直接进入真实建单表单，不加载工单列表');
for (const width of [320, 390, 430]) {
  await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
  current = await state(); assert.equal(current.overflow, false);
  assert(current.formWidth <= width);
  checks.push(`${width}px表单没有横向溢出`);
}
await page.evaluate(() => document.querySelector('iframe').contentDocument.getElementById('btnCancel').click());
await page.waitForFunction(() => !!document.querySelector('nav[aria-label="客户端入口"]'));
checks.push('表单取消返回原客户端首页');
await mode('forbidden');
await page.goto(base + '/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('createEntryStatus')?.textContent.includes('没有创建工单权限'));
current = await state();
assert.equal(current.form, false); assert.equal(current.card, false); assert.equal(current.list, false); assert.equal(current.retry, true);
checks.push('无建单权限显示说明和返回，未展示可编辑表单或重复卡片');
await page.evaluate(() => document.querySelector('iframe').contentDocument.getElementById('btnCreateGateBack').click());
await page.waitForFunction(() => !!document.querySelector('nav[aria-label="客户端入口"]'));
checks.push('无权限加载页可以返回首页');
await mode('error');
await page.goto(base + '/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('createEntryStatus')?.textContent.includes('隔离身份服务暂不可用'));
current = await state(); assert.equal(current.form, false); assert.equal(current.card, false); assert.equal(current.retry, true);
checks.push('接口503展示错误和重试，保持表单关闭');
await mode('manager');
await page.evaluate(() => document.querySelector('iframe').contentDocument.getElementById('btnRetryCreateEntry').click());
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('viewForm')?.style.display === '');
checks.push('错误后重试进入真实表单');
await page.reload();
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('viewForm')?.style.display === '');
checks.push('直达链接整页刷新仍进入建单表单');
await mode('pending');
await page.goto(base + '/delivery/m/create');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('createEntryStatus')?.textContent === '读取超时，请重新加载', undefined, { timeout: 20000 });
current = await state(); assert.equal(current.card, false); assert.equal(current.form, false); assert.equal(current.retry, true);
checks.push('15秒超时显示重新加载，未无限等待');
await mode('manager');
await page.evaluate(() => document.querySelector('iframe').contentDocument.getElementById('btnRetryCreateEntry').click());
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('viewForm')?.style.display === '');
checks.push('超时后重试可恢复');
await page.goto(base + '/delivery/m/home');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('cardCreate')?.disabled === false);
current = await state(); assert.equal(current.list, true); assert.equal(current.card, true); assert.equal(current.gate, false); assert.equal(current.form, false);
checks.push('原管理列表入口保持原列表和创建卡片');
await page.evaluate(() => document.querySelector('iframe').contentDocument.getElementById('cardCreate').click());
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('viewForm')?.style.display === '');
checks.push('原列表创建卡片仍能打开表单');
await mode('pending');
await page.goto(base + '/delivery/m/create');
await page.waitForFunction(() => !!document.querySelector('iframe')?.contentDocument?.getElementById('createEntryStatus'));
await page.evaluate(() => {
  window.__expiredReceived = false;
  window.addEventListener('message', event => {
    if (event.origin === location.origin &&
      event.source === document.querySelector('iframe').contentWindow &&
      event.data?.type === 'employee:session-expired') window.__expiredReceived = true;
  });
});
await mode('expired');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.getElementById('createEntryStatus')?.textContent.includes('登录状态已失效'));
current = await state(); assert.equal(current.form, false); assert.equal(current.card, false);
assert.equal(await page.evaluate(() => window.__expiredReceived), true);
checks.push('401保留会话失效通知和表单阻断');
network = await (await fetch(origin + '/__qa')).json();
assert(!network.requests.some(request => request.method !== 'GET'));
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/mobile-create-direct/local-checks.json',
  JSON.stringify({ checks, requests: network.requests, businessWrites: 0, notifications: 0, realPhone: false }, null, 2));
console.log({ count: checks.length, checks });
