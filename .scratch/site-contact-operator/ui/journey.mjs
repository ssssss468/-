const fs = await import('node:fs/promises');
const existing = (await listTaskSpaces()).find(space => space.name === 'site-contact-operator');
const task = existing ? await useTaskSpace('site-contact-operator') : await createTaskSpace('site-contact-operator');
const page = task.page('p1');
const checks = [];
const assert = (ok, message) => { if (!ok) throw Error(message); checks.push(message); };
const read = () => page.evaluate(() => ({
  text: document.body.innerText,
  section: document.querySelector('section[aria-label="运营方/管理方"]')?.textContent ?? '',
  input: document.querySelector('section[aria-label="运营方/管理方"] input')?.value ?? null,
  buttons: [...document.querySelectorAll('section[aria-label="运营方/管理方"] button')].map(button => ({ text: button.textContent, disabled: button.disabled })),
  alert: document.querySelector('section[aria-label="运营方/管理方"] [role="alert"]')?.textContent ?? '',
  fixture: window.operatorFixture?.current(),
  writes: window.operatorFixture?.writes,
}));
const fill = async value => page.evaluate(value => {
  const input = document.querySelector('section[aria-label="运营方/管理方"] input');
  if (!input) throw Error('operator input missing');
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const click = async text => page.evaluate(text => {
  const button = [...document.querySelectorAll('section[aria-label="运营方/管理方"] button')].find(item => item.textContent === text);
  if (!button || button.disabled) throw Error('button unavailable ' + text);
  button.click();
}, text);

await page.goto('http://127.0.0.1:5281');
await page.waitForFunction(() => !!window.operatorFixture);
await page.evaluate(() => window.operatorFixture.reset());
await page.reload();
await page.waitForFunction(() => !!document.querySelector('section[aria-label="运营方/管理方"] input'));
let state = await read();
assert(state.input === '原运营方', '初始回显已保存运营方');
assert(state.buttons.some(button => button.text === '保存运营方' && button.disabled), '未修改时保存禁用');
await fill('调试服务商确认的新运营方');
await page.waitForFunction(() => document.querySelector('section[aria-label="运营方/管理方"]')?.textContent.includes('尚未保存'));
state = await read();
assert(state.buttons.some(button => button.text === '保存运营方' && !button.disabled), '修改后可保存');
assert(state.buttons.some(button => button.text === '取消修改'), '修改后可取消');
await click('保存运营方');
await page.waitForFunction(() => window.operatorFixture.current().fields.values.operatorInfo === '调试服务商确认的新运营方');
state = await read();
assert(state.input === '调试服务商确认的新运营方' && state.fixture.revision === 5, '专用PUT保存并返回新版本和同一值');
await page.reload();
await page.waitForFunction(() => document.querySelector('section[aria-label="运营方/管理方"] input')?.value === '调试服务商确认的新运营方');
checks.push('整页重开回显保存结果');

await page.evaluate(() => window.operatorFixture.setMode('stale'));
await fill('陈旧页面修改');
await click('保存运营方');
await page.waitForFunction(() => !!document.querySelector('section[aria-label="运营方/管理方"] [role="alert"]'));
state = await read();
assert(state.alert.includes('刷新后重试'), '陈旧版本显示明确冲突');
assert(state.fixture.fields.values.operatorInfo === '调试服务商确认的新运营方', '冲突不覆盖已保存运营方');
assert(state.input === '陈旧页面修改', '冲突保留当前输入供核对');
await click('重新载入已保存资料');
await page.waitForFunction(() => document.querySelector('section[aria-label="运营方/管理方"] input')?.value === '调试服务商确认的新运营方');
checks.push('重新载入恢复服务端当前值');

await fill('将取消的修改');
await click('取消修改');
await page.waitForFunction(() => document.querySelector('section[aria-label="运营方/管理方"] input')?.value === '调试服务商确认的新运营方');
checks.push('取消修改恢复已保存值');
await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '390宽无整页横向溢出');
const screenshot = await page.screenshot({ path: 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator/ui/operator-390.png' });

await page.goto('http://127.0.0.1:5281?readonly=1');
await page.waitForFunction(() => !!document.querySelector('section[aria-label="运营方/管理方"]'));
state = await read();
assert(state.input === null && !state.buttons.some(button => button.text === '保存运营方'), '只读视图无输入和保存入口');
assert(state.section.includes('调试服务商确认的新运营方'), '只读视图显示已保存运营方');
assert(state.writes.length === 2, '仅执行一次成功保存和一次预期冲突');
const result = {
  at: new Date().toISOString(),
  boundary: '实际React DebuggingExecutionPanel，隔离HTTP持久化，无生产写入',
  checks, writes: state.writes, screenshot,
};
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator/ui/browser-results.json', JSON.stringify(result, null, 2));
console.log(result);
await task.finish({ keep: [] });
