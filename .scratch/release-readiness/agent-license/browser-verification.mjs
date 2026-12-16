const task = await createTaskSpace("readiness-license-20261216");
const page = task.page("p1");
await page.goto("http://127.0.0.1:18874");
await page.waitForFunction(() => window.licenseTest?.requests.length === 1);
const result = await page.evaluate(async () => {
  const checks = [];
  const tick = () => new Promise(resolve => setTimeout(resolve, 50));
  const check = (name, passed, evidence) => {
    checks.push({ name, passed: Boolean(passed), evidence });
    if (!passed) throw Error(name);
  };
  const submit = async () => {
    const before = window.licenseTest.requests.length;
    document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
    check('Actual form dispatch sends query', window.licenseTest.requests.length === before + 1);
    return before;
  };
  const select = async (id, label) => {
    document.getElementById(id).closest('.ant-select')
      .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await tick();
    const options = [...document.querySelectorAll('.ant-select-item-option-content')]
      .filter(element => element.offsetParent !== null);
    const option = options.find(element => element.textContent.trim() === label);
    check('Dropdown contains ' + label, Boolean(option), options.map(element => element.textContent));
    option.click();
    await tick();
  };
  const table = () => document.querySelector('tbody')?.textContent || '';
  const loading = () => Boolean(document.querySelector('.ant-spin-spinning'));
  const errorVisible = () => document.body.textContent.includes('无法读取授权列表');
  try {
    window.licenseTest.finish(0, 'INITIAL');
    await tick();
    for (const [type, label] of [[0, '常规软件授权'], [1, '特批授权'], [2, '平台功能申请'], [3, '开放平台接口申请']]) {
      await select('apply_type', label);
      const request = await submit();
      check('Type request value ' + type, window.licenseTest.requests[request].body.apply_type === type);
      window.licenseTest.finish(request, 'TYPE-' + type);
      await tick();
      check('Type response rendered ' + type, table().includes('TYPE-' + type));
    }
    await select('apply_status', '撤回');
    document.getElementById('create_time').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    document.getElementById('create_time').closest('.ant-picker').click();
    await tick();
    for (const date of ['2026-12-16', '2026-12-18']) {
      const cell = [...document.querySelectorAll('td[title="' + date + '"]')]
        .find(element => element.offsetParent !== null);
      check('Calendar displays ' + date, Boolean(cell));
      cell.querySelector('.ant-picker-cell-inner').click();
      await tick();
    }
    const filtered = await submit();
    const filterBody = window.licenseTest.requests[filtered].body;
    check('Withdrawn sends numeric 6', filterBody.apply_status === 6);
    check('Calendar sends date-only strings',
      JSON.stringify(filterBody.create_time) === '["2026-12-16","2026-12-18"]', filterBody.create_time);
    window.licenseTest.finish(filtered, 'FILTERED');
    await tick();
    const oldSuccess = await submit();
    const newSuccess = await submit();
    window.licenseTest.finish(newSuccess, 'LATEST-SUCCESS');
    await tick();
    window.licenseTest.finish(oldSuccess, 'STALE-SUCCESS');
    await tick();
    check('Old success cannot replace newest rows', table().includes('LATEST-SUCCESS') && !table().includes('STALE-SUCCESS'));
    const oldFailure = await submit();
    const latestPending = await submit();
    window.licenseTest.fail(oldFailure);
    await tick();
    check('Old failure leaves latest spinner active', loading() && !errorVisible());
    window.licenseTest.finish(latestPending, 'LATEST-AFTER-FAILURE');
    await tick();
    check('Latest success ends loading', !loading() && !errorVisible());
    const stale = await submit();
    const latestFailing = await submit();
    window.licenseTest.fail(latestFailing);
    await tick();
    check('Latest failure displays retryable error', errorVisible() && !loading());
    window.licenseTest.finish(stale, 'STALE-AFTER-FAILURE');
    await tick();
    check('Old success cannot clear latest error', errorVisible() && !table().includes('STALE-AFTER-FAILURE'));
    const retry = await submit();
    window.licenseTest.finish(retry, 'RETRY-SUCCESS');
    await tick();
    check('Retry recovers error and loading', table().includes('RETRY-SUCCESS') && !errorVisible() && !loading());
    document.querySelector('.ant-pagination-item[title="2"]').click();
    await tick();
    const page2 = window.licenseTest.requests.length - 1;
    document.querySelector('.ant-pagination-item[title="3"]').click();
    await tick();
    const page3 = window.licenseTest.requests.length - 1;
    check('Actual pagination sends page 2 then 3',
      window.licenseTest.requests[page2].body.page === 2 && window.licenseTest.requests[page3].body.page === 3);
    window.licenseTest.finish(page3, 'PAGE-3');
    await tick();
    window.licenseTest.finish(page2, 'PAGE-2-STALE');
    await tick();
    check('Latest page rows and page indicator agree',
      table().includes('PAGE-3') && document.querySelector('.ant-pagination-item-active').title === '3');
    const beforeSave = window.licenseTest.requests.length;
    [...document.querySelectorAll('button')].find(element => element.textContent.includes('创建软件授权申请')).click();
    await tick();
    document.getElementById('fixture-save').click();
    await tick();
    const savedBody = window.licenseTest.requests[beforeSave]?.body;
    check('Saved callback refreshes current page with selected filters',
      savedBody?.page === 3 && savedBody?.apply_type === 3 && savedBody?.apply_status === 6 &&
      JSON.stringify(savedBody?.create_time) === '["2026-12-16","2026-12-18"]', savedBody);
    window.licenseTest.finish(beforeSave, 'SAVED-REFRESH');
    await tick();
    check('Saved refresh result rendered', table().includes('SAVED-REFRESH') && !errorVisible());
    return { passed: true, checks, requests: window.licenseTest.requests };
  } catch (error) {
    return { passed: false, error: error.message, checks, requests: window.licenseTest.requests,
      visibleText: document.body.textContent.slice(-4000) };
  }
});
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-license/aiservice-src/.scratch/release-readiness-license/browser-verification.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (!result.passed) throw Error(result.error);
