const { JSDOM } = require('./jsdom-runner/node_modules/jsdom');
const appPort = 5246;
let checks = 0;
const assert = (value, message) => {
  if (!value) throw new Error(message);
  checks++;
};
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const context = async path => {
  const html = await (await fetch(`http://127.0.0.1:${appPort}/`)).text();
  const dom = new JSDOM(html, { url: `http://127.0.0.1:${appPort}${path}`, pretendToBeVisual: true, runScripts: 'outside-only' });
  dom.window.fetch = fetch;
  dom.window.scrollTo = () => {};
  dom.window.matchMedia = dom.window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  dom.window.ResizeObserver = dom.window.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
  dom.window.IntersectionObserver = dom.window.IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} };
  dom.window.addEventListener('error', event => console.error('[dom-error]', event.error ?? event.message));
  const app = await (await fetch(`http://127.0.0.1:${appPort}/app.js`)).text();
  dom.window.eval(app);
  return dom;
};
const ready = async (dom, expression, message, timeout = 5000) => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      if (dom.window.eval(expression)) return;
    } catch {}
    await sleep(50);
  }
  throw new Error(`${message}\n${dom.window.document.body.textContent.slice(0, 500)}`);
};
const text = dom => dom.window.document.body.textContent;
const click = (dom, label) => {
  const button = [...dom.window.document.querySelectorAll('button')].find(item => item.textContent.trim() === label);
  assert(!!button, `Missing button: ${label}\n${text(dom).slice(0, 1000)}`);
  button.click();
};
const set = (dom, selector, value) => {
  const input = dom.window.document.querySelector(selector);
  assert(!!input, `Missing input: ${selector}`);
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
};
const state = async dom => (await (await fetch(`http://127.0.0.1:${appPort}/qa/state`)).json());
const control = async body => (await (await fetch(`http://127.0.0.1:${appPort}/qa/control`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})).json());

(async () => {
  await control({ reset: true, scenario: 'debug-missing' });
  let dom = await context('/debug');
  await ready(dom, '!!document.querySelector(\'[aria-label="调试准备待补项"]\')', 'Missing preparation notice did not render');
  assert(text(dom).includes('调试准备待补齐：关联项目、关联子系统、运营方/管理方。'), 'Missing preparation labels are incomplete');
  assert(!!dom.window.document.querySelector('[aria-label="调试准备待补项"] a[href="/delivery/associate/fixture"]'), 'Association route button missing');
  assert(!dom.window.document.querySelector('details.subsystem-details') && !dom.window.document.querySelector('[aria-label="运营方/管理方"]'), 'Embedded preparation editor remains on debug page');
  assert(!(await state(dom)).requests.some(item => item.path.includes('/operator-info')), 'Old mobile operator endpoint was called');
  dom.window.document.querySelector('[aria-label="调试准备待补项"] a').click();
  await ready(dom, 'window.location.pathname==="/delivery/associate/fixture"', 'Association route did not open');
  await ready(dom, 'document.body.textContent.includes("关联项目和子系统")', 'Association page did not render');
  dom.window.close();

  await control({ reset: true, scenario: 'debug-complete' });
  dom = await context('/debug');
  await ready(dom, 'document.body.textContent.includes("调试执行情况") && !document.querySelector(\'[aria-label="调试准备待补项"]\')', 'Complete preparation state did not load');
  click(dom, '提交调试回单');
  await ready(dom, '!!document.querySelector(\'[aria-label="提交待补内容"]\')', 'Receipt missing feedback did not render');
  assert(!text(dom).includes('关联页补齐'), 'Complete preparation was treated as incomplete');
  assert((await state(dom)).requests.every(item => item.method === 'GET'), 'Incomplete receipt reached execution API');
  const close = [...dom.window.document.querySelectorAll('[role=dialog] button')].find(item => item.textContent === '继续填写');
  assert(!!close, 'Missing feedback close button');
  close.click();
  click(dom, '完成现场核查');
  await ready(dom, '!!document.querySelector(\'[aria-label="提交待补内容"]\')', 'Task missing feedback did not render');
  assert((await state(dom)).requests.every(item => item.method === 'GET'), 'Incomplete task reached execution API');
  dom.window.close();

  await control({ reset: true, scenario: 'association-pending' });
  dom = await context('/delivery/associate/fixture');
  await ready(dom, '!!document.querySelector("#association-operator-info")', 'Association operator input missing');
  assert(text(dom).includes('当前调试服务商来自外部施工管理系统，由项目经理代为填写运营方/管理方。'), 'External provider mode copy missing');
  set(dom, '#association-operator-info', '  外部运营方  ');
  await ready(dom, 'document.querySelector("#association-operator-info")?.value==="  外部运营方  "', 'Operator input state did not update');
  await ready(dom, '[...document.querySelectorAll("button")].some(button=>button.textContent.trim()==="确认关联并回填工单"&&!button.disabled)', 'Association submit stayed disabled');
  click(dom, '确认关联并回填工单');
  await ready(dom, `fetch("http://127.0.0.1:${appPort}/qa/state").then(response=>response.json()).then(value=>value.operator==="外部运营方")`, 'Association completion failed');
  let requests = await state(dom);
  assert(!requests.requests.some(item => item.method === 'PUT' && item.path.endsWith('/operator-info')), 'Completion incorrectly used operator endpoint');
  assert(requests.operator === '外部运营方', 'Trimmed operator was not saved by complete');
  dom.window.close();

  await control({ reset: true, scenario: 'association-editable', operator: '隔离运营方' });
  dom = await context('/delivery/associate/fixture');
  await ready(dom, 'document.querySelector("#association-operator-info")?.value==="隔离运营方"', 'Saved operator did not load');
  set(dom, '#association-operator-info', '更新后的运营方');
  await ready(dom, 'document.querySelector("#association-operator-info")?.value==="更新后的运营方"', 'Operator edit state did not update');
  click(dom, '保存运营方/管理方');
  await ready(dom, `fetch("http://127.0.0.1:${appPort}/qa/state").then(response=>response.json()).then(value=>value.operator==="更新后的运营方")`, 'Operator save failed');
  requests = await state(dom);
  assert(requests.requests.some(item => item.method === 'PUT' && item.path.endsWith('/operator-info')), 'Association operator endpoint missing');

  await control({ operator: '更新后的运营方', operatorConflict: true, bumpRevision: true });
  set(dom, '#association-operator-info', '冲突修改');
  await ready(dom, 'document.querySelector("#association-operator-info")?.value==="冲突修改"', 'Conflict edit state did not update');
  click(dom, '保存运营方/管理方');
  await ready(dom, 'document.body.textContent.includes("工单已更新，本次未保存")', 'Operator conflict feedback missing');
  requests = await state(dom);
  assert(requests.operator === '更新后的运营方', 'Conflict changed saved operator');
  dom.window.close();

  await control({ reset: true, scenario: 'association-readonly', operator: '只读运营方' });
  dom = await context('/delivery/associate/fixture');
  await ready(dom, 'document.body.textContent.includes("已保存：只读运营方")', 'Completed operator value missing');
  assert(!dom.window.document.querySelector('#association-operator-info') && !text(dom).includes('保存运营方/管理方'), 'Completed operator remains editable');
  dom.window.close();
  console.log(`PASS ${checks} actual-component DOM checks across debug missing/complete and association complete/edit/conflict/readonly`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
