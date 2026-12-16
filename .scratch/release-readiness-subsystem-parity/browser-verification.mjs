const task = await useTaskSpace("readiness-subsystem-18");
const page = task.page("p1");
await page.goto("http://127.0.0.1:18876");
await page.waitForFunction(() => document.querySelector('button[aria-label="软件系统"]'));
const result = await page.evaluate(async () => {
  const checks = [];
  const tick = () => new Promise(resolve => setTimeout(resolve, 70));
  const check = (name, passed, evidence) => {
    checks.push({ name, passed: Boolean(passed), evidence });
    if (!passed) throw Error(name);
  };
  const open = async label => {
    const trigger = document.querySelector('button[aria-label="' + label + '"]');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await tick();
    return [...document.querySelectorAll('[role="option"]')];
  };
  const select = async (label, value) => {
    const options = await open(label);
    const option = options.find(element => element.textContent.trim() === value);
    check('Dropdown contains ' + value, Boolean(option), options.map(element => element.textContent.trim()));
    option.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await tick();
  };
  const submit = async () => {
    document.getElementById('subsystem-create-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await tick();
  };
  try {
    check('Project is fixed to current task', document.body.textContent.includes('本单正式项目') && !document.getElementById('subsystem-project-search'));
    check('Automatic number replaces name input', document.body.textContent.includes('SYS-202612-000001') && !document.getElementById('grid-create-name'));
    const expected = window.subsystemTest.options;
    for (const system of expected.softwareSystems) {
      await select('软件系统', system);
      const options = await open('软件类型');
      check('Linked software options for ' + system,
        JSON.stringify(options.map(element => element.textContent.trim())) === JSON.stringify(expected.softwareTypes[system]));
      options[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await tick();
    }
    await select('软件系统', '车位引导系统');
    await submit();
    check('Changing system clears old software and blocks incomplete submission', window.subsystemTest.requests.length === 0 && document.querySelector('[role="alert"]'));
    await select('软件类型', 'MPGS');
    check('Optional solution defaults empty', document.querySelector('button[aria-label="解决方案"]').textContent.includes('不填写'));
    const note = document.getElementById('subsystem-note');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(note, '隔离页面资料');
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    await submit();
    const first = window.subsystemTest.requests[0];
    check('Task form calls only task scoped endpoint', first.url === '/api/delivery-migrated/project-association/ticket18/create-subsystem');
    check('Task body uses canonical model and current revision',
      first.body.projectId === 'recProject' && first.body.softwareSystem === '车位引导系统' &&
      first.body.softwareType === 'MPGS' && first.body.solution === '' && first.body.revision === 2 &&
      !Object.hasOwn(first.body, 'name') && !Object.hasOwn(first.body, 'solutionTags'), first.body);
    check('Request is persisted before network completion',
      JSON.parse(sessionStorage.getItem('ais-grid-creation:ticket18:subsystem:recProject')).draft.requestId === first.body.requestId);
    window.subsystemTest.fail(0);
    await tick();
    check('Uncertain failure locks original form', document.querySelector('button[aria-label="软件系统"]').disabled);
    [...document.querySelectorAll('button')].find(element => element.textContent === '关闭并保留本次请求').click();
    await tick();
    check('Closing uncertain form keeps pending storage', !document.querySelector('[role="dialog"]') &&
      Boolean(sessionStorage.getItem('ais-grid-creation:ticket18:subsystem:recProject')));
    document.getElementById('open-task').click();
    await tick();
    check('Reopen restores software choice and locked request',
      document.querySelector('button[aria-label="软件系统"]').textContent.includes('车位引导系统') &&
      document.querySelector('button[aria-label="软件类型"]').textContent.includes('MPGS') &&
      document.querySelector('button[aria-label="软件系统"]').disabled);
    await submit();
    check('Retry preserves complete request and UUID',
      JSON.stringify(window.subsystemTest.requests[1].body) === JSON.stringify(first.body));
    window.subsystemTest.finish(1);
    await tick();
    const created = JSON.parse(document.getElementById('created-record').textContent);
    check('Created callback selects formal Base reference and number',
      created.id.startsWith('base:recFixture') && created.number.startsWith('SYS-202612-') &&
      created.softwareSystem === '车位引导系统' && created.softwareType === 'MPGS', created);
    check('Confirmed result clears pending storage', sessionStorage.getItem('ais-grid-creation:ticket18:subsystem:recProject') === null);
    document.getElementById('open-task').click();
    await tick();
    await select('软件类型', 'ACMS');
    const solutions = await open('解决方案');
    check('Both entries share six optional single solution options',
      JSON.stringify(solutions.map(element => element.textContent.trim())) === JSON.stringify(['不填写', ...expected.solutions]));
    solutions.find(element => element.textContent.trim() === '充电')
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await tick();
    await submit();
    check('Different request can create same project with current solution',
      window.subsystemTest.requests[2].body.requestId !== first.body.requestId &&
      window.subsystemTest.requests[2].body.solution === '充电');
    window.subsystemTest.finish(2);
    await tick();
    return { passed: true, checks, requests: window.subsystemTest.requests };
  } catch (error) {
    return { passed: false, error: error.message, checks, requests: window.subsystemTest.requests,
      text: document.body.textContent.slice(-2000) };
  }
});
const fs = await import('node:fs/promises');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-subsystem-parity/aiservice-src/.scratch/release-readiness-subsystem-parity/browser-verification.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (!result.passed) throw Error(result.error);
