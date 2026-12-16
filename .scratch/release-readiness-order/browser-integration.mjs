const fs = await import('node:fs/promises');
const assert = (await import('node:assert/strict')).default;
const base = 'http://127.0.0.1:5392';
const name = 'ais-release-readiness-20261216';
const previous = (await listTaskSpaces()).find(space => space.name === name);
const task = previous ? await useTaskSpace(name) : await createTaskSpace(name);
const page = task.page('p1');
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ fail: false, denied: false, version: 1, empty: false, noRequirements: false, urlOnly: false, requirementCase: null }) });
const evidence = { views: {}, tests: [] };
for (const [kind, route] of [['pc', '/qa/pc'], ['provider', '/qa/provider'], ['association', '/delivery/associate/11111111-1111-4111-8111-111111111111'], ['mobile', '/qa/mobile'], ['compact', '/qa/compact']]) {
  await page.goto(base + route);
  await page.waitForFunction(() => document.querySelector('[data-detail-field="现场联系人联系方式"]'), undefined, { timeout: 20000 });
  const view = await page.evaluate(() => ({
    fields: [...document.querySelectorAll('[data-detail-field]')].map(element => ({
      label: element.getAttribute('data-detail-field'),
      value: element.querySelector('dd')?.textContent.replace(/\s+/g, ' ').trim(),
    })),
    links: [...document.querySelectorAll('a')].map(element => element.getAttribute('href')),
    projectLinks: [...document.querySelectorAll('[data-detail-field="项目名称"] a')].map(element => element.getAttribute('href')),
    contractLabels: [...document.querySelectorAll('dt')].filter(element => element.textContent === '合同名称').length,
    text: document.body.innerText,
  }));
  evidence.views[kind] = view;
  assert.equal(view.projectLinks.length, ['pc', 'provider'].includes(kind) ? 1 : 0, kind + ' project navigation');
  if (['pc', 'provider'].includes(kind)) assert.equal(view.projectLinks[0], '/delivery/projects/11111111-1111-4111-8111-111111111111');
  assert.equal(view.contractLabels, 1, kind + ' contract name appears once');
  assert.equal(view.fields.find(field => field.label === '合同名称')?.value, '共同合同');
  if (kind !== 'pc') {
    for (const field of evidence.views.pc.fields) {
      if (kind === 'compact' && ['项目名称', '服务地址', '预期施工开始时间'].includes(field.label)) continue;
      assert.equal(view.fields.find(item => item.label === field.label)?.value, field.value, kind + ' / ' + field.label);
    }
  }
  const address = view.fields.findIndex(field => field.label === '服务地址');
  if (address >= 0) assert.equal(view.fields[address + 1].label, '项目负责人');
  assert(!view.fields.some(field => field.label === '经纬度'));
  for (const value of ['SYS-202612-000123', '停车系统', '正式软件', '历史子系统名称', 'SOURCE-UNVERIFIED']) assert(view.text.includes(value), kind + ' subsystem ' + value);
  assert(view.text.includes('MAT-001') && view.text.includes('MAT-002'));
  assert(view.text.includes('物料一') && view.text.includes('物料二'));
  assert(view.links.includes('https://example.com/checklist.pdf?x=1&y=2'));
  assert(view.links.includes('https://example.com/construction.pdf'));
  assert(view.text.includes('历史调试资料'));
  if (kind === 'association') {
    assert(view.text.includes('待审核'));
    for (const value of ['施工甲', '调试乙', '协助丙', '创建时间']) assert(view.text.includes(value));
  }
  await page.cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), kind + ' mobile width');
  await page.cdp('Emulation.clearDeviceMetricsOverride');
  evidence.tests.push({ name: kind + '-same-fields-links-390', pass: true });
}
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ fail: true }) });
await page.goto(base + '/delivery/associate/11111111-1111-4111-8111-111111111111');
await page.waitForFunction(() => document.body.innerText.includes('工单详情加载失败'), undefined, { timeout: 15000 });
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-detail-field]').length), 0);
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ fail: false, version: 2 }) });
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent.includes('重试读取整单信息')).click());
await page.waitForFunction(() => document.querySelector('[data-detail-field="服务地址"]')?.textContent.includes('v2'), undefined, { timeout: 15000 });
evidence.tests.push({ name: 'association-failure-retry-fresh-data', pass: true });
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ denied: true }) });
await page.reload();
await page.waitForFunction(() => document.body.innerText.includes('仅本任务办理人'), undefined, { timeout: 15000 });
assert.equal(await page.evaluate(() => document.querySelectorAll('[data-detail-field]').length), 0);
evidence.tests.push({ name: 'association-403-no-field-leak', pass: true });
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ denied: false, version: 1 }) });
await page.goto(base + '/qa/home');
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('.view-ticket'), undefined, { timeout: 15000 });
console.log(await page.snapshot());
await page.evaluate(() => document.querySelector('iframe').contentDocument.querySelector('.view-ticket').click());
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('[data-detail-field="销售员"]'), undefined, { timeout: 15000 });
const home = await page.evaluate(() => {
  const doc = document.querySelector('iframe').contentDocument;
  return {
    fields: [...doc.querySelectorAll('[data-detail-field]')].map(element => ({
      label: element.getAttribute('data-detail-field'), value: element.querySelector('.dt-v')?.textContent.replace(/\s+/g, ' ').trim(),
    })),
    links: [...doc.querySelectorAll('#dtBody a')].map(element => element.getAttribute('href')),
    text: doc.querySelector('#dtBody').innerText,
    overflow: doc.documentElement.scrollWidth > 391,
  };
});
evidence.views.home = home;
for (const field of evidence.views.pc.fields) {
  assert.equal(home.fields.find(item => item.label === field.label)?.value, field.value, 'home / ' + field.label);
}
assert.equal(home.overflow, false);
assert.equal(home.fields.find(field => field.label === '当前节点').value, '施工');
assert(home.links.includes('https://example.com/checklist.pdf?x=1&y=2'));
assert(home.links.includes('https://example.com/construction.pdf'));
assert(home.text.includes('MAT-001') && home.text.includes('MAT-002'));
assert(!home.fields.some(field => field.label === '经纬度'));
for (const value of ['SYS-202612-000123', '停车系统', '正式软件', '历史子系统名称', 'SOURCE-UNVERIFIED']) assert(home.text.includes(value));
evidence.tests.push({ name: 'home-list-click-common-fields-links-materials', pass: true });
await fetch(base + '/qa/control', { method: 'POST', body: JSON.stringify({ version: 3 }) });
await page.reload();
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('.view-ticket'), undefined, { timeout: 15000 });
await page.evaluate(() => document.querySelector('iframe').contentDocument.querySelector('.view-ticket').click());
await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('[data-detail-field="服务地址"]')?.textContent.includes('v3'), undefined, { timeout: 15000 });
evidence.tests.push({ name: 'home-reload-reopens-latest-server-data', pass: true });
const security = await page.evaluate(async () => {
  const win = document.querySelector('iframe').contentWindow;
  const fixture = await (await fetch('/qa/data')).json();
  fixture.document.values.constructionChecklistUrl = 'javascript:window.bad=1';
  fixture.document.values.constructionProjectList = '<img src=x onerror=window.bad=1>';
  fixture.document.materialRows[0].materialList = '<script>window.bad=1</script>';
  win.renderTicketDetail({ ...fixture.detail, id: fixture.document.ticketId }, fixture.document);
  return {
    unsafeLinks: [...win.document.querySelectorAll('#dtBody a')].filter(anchor => !/^https?:\/\//i.test(anchor.getAttribute('href'))).length,
    injected: win.document.querySelectorAll('#dtBody script,#dtBody img').length,
    literal: win.document.querySelector('#dtBody').textContent.includes('<script>window.bad=1</script>'),
  };
});
assert.equal(security.unsafeLinks, 0);
assert.equal(security.injected, 0);
assert(security.literal);
evidence.tests.push({ name: 'home-unsafe-link-and-field-escaping', pass: true });

async function readVariant(kind, route) {
  await page.goto(base + route);
  if (kind === 'home') {
    await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('.view-ticket'), undefined, { timeout: 15000 });
    await page.evaluate(() => document.querySelector('iframe').contentDocument.querySelector('.view-ticket').click());
    await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('[data-detail-field="工单标题"]'), undefined, { timeout: 15000 });
  } else {
    await page.waitForFunction(() => document.querySelector('[data-detail-field="现场联系人联系方式"]'), undefined, { timeout: 15000 });
  }
  return page.evaluate(isHome => {
    const doc = isHome ? document.querySelector('iframe').contentDocument : document;
    const scope = isHome ? doc.querySelector('#dtBody') : doc;
    return {
      fields: [...scope.querySelectorAll('[data-detail-field]')].map(element => ({
        label: element.getAttribute('data-detail-field'),
        value: element.querySelector('dd,.dt-v')?.textContent.replace(/\s+/g, ' ').trim(),
      })),
      links: [...scope.querySelectorAll('a')].map(anchor => ({ url: anchor.getAttribute('href'), text: anchor.textContent.trim() })),
      projectLinks: [...scope.querySelectorAll('[data-detail-field="项目名称"] a')].map(anchor => anchor.getAttribute('href')),
      material: !!scope.querySelector('[aria-label="物料清单"]'),
      labels: [...scope.querySelectorAll('dt,p,h3,.dt-k,.font-semibold')].map(element => element.textContent.trim()),
      transfers: [...scope.querySelectorAll('button')].filter(button => button.textContent.trim() === '转派').length,
      text: isHome ? scope.textContent : doc.body.textContent,
    };
  }, kind === 'home');
}
const variantRoutes = [
  ['pc', '/qa/pc'], ['provider', '/qa/provider'],
  ['association', '/delivery/associate/11111111-1111-4111-8111-111111111111'],
  ['mobile', '/qa/mobile'], ['compact', '/qa/compact'], ['home', '/qa/home'],
];
evidence.variants = {};
for (const variant of ['urlOnly', 'empty', 'noRequirements']) {
  await fetch(base + '/qa/control', {
    method: 'POST',
    body: JSON.stringify({ empty: false, noRequirements: false, urlOnly: false, [variant]: true }),
  });
  const views = {};
  for (const [kind, route] of variantRoutes) {
    const view = await readVariant(kind, route);
    views[kind] = view;
    assert(!view.fields.some(field => field.label === '经纬度'), variant + '/' + kind + ' readonly coordinates');
    const navigates = variant !== 'empty' && ['pc', 'provider'].includes(kind);
    assert.equal(view.projectLinks.length, navigates ? 1 : 0, variant + '/' + kind + ' project navigation');
    const value = label => view.fields.find(field => field.label === label)?.value;
    if (variant === 'urlOnly') {
      for (const suffix of ['construction', 'debug']) {
        const url = 'https://example.com/url-only-' + suffix + '.pdf';
        assert(view.links.some(link => link.url === url && link.text === '点击查看文档'), kind + ' URL-only ' + suffix);
      }
    }
    if (variant === 'empty') {
      for (const label of ['现场联系人', '现场联系人联系方式', '项目负责人']) assert.equal(value(label), '—', kind + ' / ' + label);
      assert(!view.text.includes('待来源系统回填'));
      if (kind === 'mobile' || kind === 'compact') {
        for (const label of ['销售合同', '合同名称', '销售员', '服务等级', '施工清单', '施工交底资料', '调试交底资料', '关联子系统']) {
          assert(!view.fields.some(field => field.label === label), kind + ' empty optional ' + label);
        }
        assert.equal(view.material, false);
      }
    }
    if (variant === 'noRequirements') {
      assert.equal(value('施工要求'), '无需施工');
      assert.equal(value('调试要求'), '无需调试');
      for (const label of ['施工清单', '施工交底资料', '调试交底资料', '预期施工开始时间', '预期施工结束时间', '施工服务商', '调试服务商', '协助调试服务商']) {
        assert(!view.labels.includes(label), kind + ' explicit no-service hides ' + label);
      }
      assert(!view.labels.includes('服务商信息'));
      assert.equal(view.transfers, 0);
    }
    if (kind === 'compact') {
      for (const label of ['工单号', '项目名称', '服务地址', '预期施工开始时间']) assert(!view.fields.some(field => field.label === label));
    }
    evidence.tests.push({ name: variant + '-' + kind, pass: true });
  }
  evidence.variants[variant] = views;
}
const preserved = await (await fetch(base + '/qa/data')).json();
assert.equal(preserved.document.values.longitude, 113);
assert.equal(preserved.document.values.latitude, 23);
evidence.tests.push({ name: 'internal-coordinates-preserved-readonly-hidden', pass: true });
evidence.requirementCases = {};
const cases = [
  ['both', true, true], ['constructionOnly', true, false], ['debugOnly', false, true],
  ['neither', false, false], ['unknown', true, true],
];
for (const [name, construction, debugging] of cases) {
  await fetch(base + '/qa/control', {
    method: 'POST',
    body: JSON.stringify({ empty: false, noRequirements: false, urlOnly: false, requirementCase: name }),
  });
  const views = {};
  for (const [kind, route] of variantRoutes) {
    const view = await readVariant(kind, route);
    views[kind] = view;
    const constructionFields = ['施工清单', '施工交底资料', '预期施工结束时间'];
    const debuggingFields = ['调试交底资料'];
    for (const label of constructionFields) assert.equal(view.labels.includes(label), construction, name + '/' + kind + '/' + label);
    for (const label of debuggingFields) assert.equal(view.labels.includes(label), debugging, name + '/' + kind + '/' + label);
    if (['pc', 'provider', 'association'].includes(kind)) {
      assert.equal(view.labels.includes('施工服务商'), construction, name + '/' + kind + '/construction provider');
      assert.equal(view.labels.includes('调试服务商'), debugging, name + '/' + kind + '/debug provider');
      assert.equal(view.labels.includes('协助调试服务商'), debugging, name + '/' + kind + '/assist provider');
    }
    if (['pc', 'provider'].includes(kind)) assert.equal(view.labels.includes('服务商信息'), construction || debugging, name + '/' + kind + ' provider card');
    if (!construction && !debugging) assert.equal(view.transfers, 0);
    for (const label of ['施工要求', '调试要求', '验收要求', '合同名称', '现场联系人', '现场联系人联系方式', '关联子系统']) assert(view.labels.includes(label), name + '/' + kind + ' independent ' + label);
    assert(view.text.includes('MAT-001') && view.text.includes('SYS-202612-000123'));
    if (kind === 'provider') {
      assert(!view.labels.includes('验收附件'));
      assert(!view.links.some(link => link.url === 'https://example.com/restricted.pdf'));
    }
    evidence.tests.push({ name: 'requirements-' + name + '-' + kind + '-with-history', pass: true });
  }
  const retained = await (await fetch(base + '/qa/data')).json();
  assert.equal(retained.document.values.constructionProjectList, '施工资料');
  assert.equal(retained.document.values.debugProjectList, '历史调试资料');
  assert.equal(retained.document.values.constructionStaffId, '33333333-3333-4333-8333-333333333333');
  assert.equal(retained.document.values.debugStaffId, '44444444-4444-4444-8444-444444444444');
  assert.equal(retained.document.values.acceptanceFiles.length, 1);
  evidence.requirementCases[name] = views;
}
await fs.writeFile(new URL('browser-results.json', import.meta.url), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify(evidence.tests, null, 2));
