const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { launch } = require('./cdp.cjs');
const origin = 'http://127.0.0.1:18242';
const results = path.join(__dirname, '../results');
const evidence = path.join(__dirname, 'evidence');
fs.mkdirSync(results, { recursive: true }); fs.mkdirSync(evidence, { recursive: true });
const report = { startedAt: new Date().toISOString(), browser: 'headless Edge/CDP; DOM events only; no system input',
  boundary: {
    real: ['DebuggingTransferPage React + canonical Radix components + production CSS', 'loopback HTTP',
      'DebuggingTransferService', 'DebugTaskNotificationService payload/outbox', 'ProviderAssignmentService',
      'DeliveryDirectoryService', 'MobileWorkController.detail', 'mobileTasks', 'mobileWorkInfo', 'WorkInfoDetails React'],
    isolated: ['SDK axios -> loopback axios', 'transactional in-memory Drizzle fixture incl outbox, not production SQL',
      'A1/A5/provider directory', 'actor/group membership/auth mapping', 'DeliveryFieldsService.get aggregate adapter reads persisted row with real readDeliveryFieldValues',
      'debugging state/acceptance planned task dependencies', 'bot transport captures actual card args; no external send'],
    production: 'A14 NOT TESTED: no real group send, production transfer, cross-account login or file platform permission/open',
  }, scenarios: [] };
let c, seed;
async function api(url, input, method) {
  const r = await fetch(origin + url, { method: method || (input === undefined ? 'GET' : 'POST'),
    headers: { 'content-type': 'application/json' }, body: input === undefined ? undefined : JSON.stringify(input) });
  return { status: r.status, data: await r.json() };
}
const control = async input => { const r = await api('/qa/control', input); assert.equal(r.status, 200, JSON.stringify(r)); return r.data; };
const state = async () => (await api('/qa/state')).data;
const endpoint = () => '/api/delivery-migrated/debugging/tickets/' + seed.id + '/transfer/external/' + seed.requestId;
const complete = changes => ({ staffId: seed.external, revision: 1, debugProjectListId: seed.files[1].id, ...changes });
async function reset(options = {}) {
  const r = await api('/qa/reset', options); assert.equal(r.status, 200, JSON.stringify(r)); seed = r.data; return seed;
}
async function navigate(url = seed.url) {
  await c.send('Page.navigate', { url: origin + url });
  await c.wait('document.readyState==="complete" && document.querySelector("main")');
}
async function pending(options = {}) {
  await reset(options); await navigate(); await c.wait('document.querySelector("[aria-label=\\"新的外部调试服务商\\"]")');
}
async function select(label, text) {
  await c.evaluate(`(()=>{const x=document.querySelector('[aria-label=${JSON.stringify(label)}]');if(!x)throw Error('missing trigger');x.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerType:'mouse',ctrlKey:false}));return true})()`);
  await c.wait('document.querySelector("[role=option]")');
  const options = await c.evaluate('[...document.querySelectorAll("[role=option]")].map(x=>x.textContent)');
  assert(options.includes(text), 'option absent: ' + JSON.stringify(options));
  await c.evaluate(`(()=>{const x=[...document.querySelectorAll('[role=option]')].find(x=>x.textContent===${JSON.stringify(text)});x.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,pointerType:'mouse'}));x.click();return true})()`);
  await c.wait('!document.querySelector("[role=listbox]")');
  await c.wait(`document.querySelector('[aria-label=${JSON.stringify(label)}]').textContent.includes(${JSON.stringify(text)})`);
  return options;
}
async function choose() { await select('新的外部调试服务商', '外部承接人'); await select('调试交底资料', seed.files[1].name); }
async function submit() { await c.evaluate('document.querySelector("button[type=submit]").click();true'); }
const readButton = '[...document.querySelectorAll("button")].find(x=>x.textContent==="重新读取")';
async function reread() { await c.evaluate(`${readButton}.click();true`); }
async function assertBusyControls() {
  const controls = await c.evaluate(`({
    readDisabled:${readButton}.disabled,
    selects:[...document.querySelectorAll('[role=combobox]')].map(x=>x.disabled),
    submitDisabled:document.querySelector('button[type=submit]')?.disabled
  })`);
  assert.equal(controls.readDisabled, true);
  assert.deepEqual(controls.selects, [true, true]);
  assert.equal(controls.submitDisabled, true);
  return controls;
}
async function assertReadFailure(success = false) {
  await c.wait('document.querySelector("[role=alert]")');
  assert((await c.evaluate('document.querySelector("[role=alert]").textContent')).includes('隔离注入'));
  assert.equal(await c.evaluate('document.querySelectorAll("main>section").length'), 0);
  assert.equal(await c.evaluate('document.querySelectorAll("[role=combobox],button[type=submit]").length'), 0);
  assert.equal(await c.evaluate(`${readButton}.disabled`), false);
  const text = await c.evaluate('document.body.innerText');
  assert(text.includes(success ? '本次回填已提交成功，结果回读失败' : '当前选择会保留'));
  if (success) assert(text.includes('无需重复提交'));
  else assert(!text.includes('本次回填已提交成功'));
}
function recoveryEvidence(name, value) {
  fs.writeFileSync(path.join(evidence, name + '-http-persistence.json'), JSON.stringify(value, null, 2));
}
function assertCompletionLogs(before, after) {
  const delta = after.data.dly_ticket_log.slice(before.data.dly_ticket_log.length);
  assert.deepEqual(delta.map(x => x.action), ['debugging_external_transfer_completed', 'debug_task_notification']);
}
async function screenshot(name) {
  const { data } = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(evidence, name + '.png'), Buffer.from(data, 'base64'));
  fs.writeFileSync(path.join(evidence, name + '.json'), JSON.stringify(await c.evaluate(`({
    text:document.body.innerText, width:innerWidth, scrollWidth:document.documentElement.scrollWidth,
    links:[...document.querySelectorAll('a')].map(x=>({text:x.textContent,href:x.href}))
  })`), null, 2));
}
function save() {
  report.counts = { total: report.scenarios.length, passed: report.scenarios.filter(x => x.status === 'passed').length,
    failed: report.scenarios.filter(x => x.status === 'failed').length };
  fs.writeFileSync(path.join(results, '02-dom-http.json'), JSON.stringify(report, null, 2));
}
async function scenario(id, matrix, name, fn) {
  const start = Date.now();
  try { const details = await fn(); report.scenarios.push({ id, matrix, name, status: 'passed', ms: Date.now() - start, details }); console.log('PASS', id, name); }
  catch (e) {
    report.scenarios.push({ id, matrix, name, status: 'failed', ms: Date.now() - start, error: e.stack });
    console.log('FAIL', id, e.message);
    try { await screenshot(id + '-failure'); } catch {}
  }
  save();
}
(async () => {
  c = await launch();
  try {
    await c.send('Network.enable');
    await c.send('Network.setBlockedURLs', { urls: ['*feishu.cn/*', '*feishuapp.com/*', '*workbuddy.cn/*'] });
    report.version = await c.send('Browser.getVersion');
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await scenario('S01', ['A02'], '真实页面调试目录6条，不混施工4条', async () => {
      await pending();
      const options = await select('调试交底资料', seed.files[1].name);
      assert.deepEqual(options.slice(1), seed.files.map(f => f.name));
      for (const file of seed.construction) assert(!options.includes(file.name));
      return { options };
    });
    await scenario('S02', ['A03'], '可信历史预填，同名伪链接要求重选', async () => {
      await pending({ prefill: true });
      assert((await c.evaluate('document.querySelector(\'[aria-label="调试交底资料"]\').textContent')).includes(seed.files[1].name));
      assert(!(await c.evaluate('document.body.innerText')).includes('请重新选择调试交底资料'));
      await screenshot('valid-prefill-390');
      await pending({ badUrl: true });
      assert((await c.evaluate('document.body.innerText')).includes('请重新选择调试交底资料'));
      assert(!(await c.evaluate('document.querySelector(\'[aria-label="调试交底资料"]\').textContent')).includes(seed.files[1].name));
      await screenshot('invalid-history-390');
    });
    await scenario('S03', ['A02', 'A03'], '缺人员或资料不能由页面提交', async () => {
      await pending();
      assert.equal(await c.evaluate('document.querySelector("button[type=submit]").disabled'), true);
      await select('新的外部调试服务商', '外部承接人');
      assert.equal(await c.evaluate('document.querySelector("button[type=submit]").disabled'), true);
      await select('调试交底资料', seed.files[1].name);
      assert.equal(await c.evaluate('document.querySelector("button[type=submit]").disabled'), false);
      return { posts: (await state()).traffic.filter(x => x.method === 'POST').length };
    });
    await scenario('S04', ['A04', 'A06', 'A08'], 'React选择经HTTP真实服务共同回填与完成刷新', async () => {
      await pending(); await choose(); await submit();
      await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      const s = await state(), row = s.data.dly_ticket[0], selected = seed.files[1];
      assert.equal(row.deliveryFields.debugStaffId, seed.external);
      assert.equal(row.handlerStaffId, seed.external); assert.equal(row.deliveryRevision, 2);
      assert.equal(row.deliveryFields.debugProjectList, selected.name);
      assert.equal(row.deliveryFields.debugProjectListUrl, selected.url);
      assert(s.data.dly_ticket_log.some(x => x.content.includes(selected.name) && x.content.includes(selected.url)));
      assert.equal(s.traffic.find(x => x.method === 'POST').status, 200);
      assert.equal(s.messages.length, 2);
      const personal = s.sends.find(x => x.args[3] === 'user_id');
      assert(personal); assert.equal(personal.databaseAtSend.dly_ticket[0].deliveryFields.debugProjectListUrl, selected.url);
      assert.equal(personal.databaseAtSend.dly_ticket[0].deliveryFields.debugStaffId, seed.external);
      const button = personal.args[1].elements.flatMap(x => x.actions || []).find(x => x.tag === 'button');
      assert(button.url.endsWith('/delivery/m/work/' + seed.id + '?category=debugging&task=debugging'));
      assert.equal(personal.args[0], 'lark-1879439246345450'); assert(personal.args[2].length <= 50);
      const group = s.messages.find(x => x.type === 'chat_id');
      assert(JSON.stringify(group.card).includes('调试交底资料'));
      await screenshot('completed-390');
      await navigate(); await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      assert((await c.evaluate('[...document.querySelectorAll("a")].map(x=>x.href)')).includes(selected.url));
      await screenshot('completed-reload-390');
      fs.writeFileSync(path.join(evidence, 'success-http-notification-persistence.json'), JSON.stringify(s, null, 2));
      return { revision: row.deliveryRevision, totalCards: s.messages.length, personalButton: button, actualPayloadEvidence: 'qa/evidence/success-http-notification-persistence.json' };
    });
    await scenario('S05', ['A07'], '新人员真实MobileWorkController授权/资料投影与手机组件读取', async () => {
      await control({ actor: 'external' });
      const response = await api('/api/delivery-migrated/mobile-work/' + seed.id);
      assert.equal(response.status, 200, JSON.stringify(response.data));
      assert.equal(response.data.info.debugProjectListUrl, seed.files[1].url);
      assert(response.data.tasks.some(t => t.id === 'debugging'));
      await navigate('/delivery/m/work/' + seed.id + '?category=debugging&task=debugging');
      await c.wait('document.body.innerText.includes("调试交底资料")');
      assert((await c.evaluate('[...document.querySelectorAll("a")].map(x=>x.href)')).includes(seed.files[1].url));
      await screenshot('new-person-mobile-390');
      return response.data;
    });
    await scenario('S06', ['A07'], '旧人员同一真实任务接口及手机页面403', async () => {
      await control({ actor: 'source' });
      const response = await api('/api/delivery-migrated/mobile-work/' + seed.id);
      assert.equal(response.status, 403);
      await navigate('/delivery/m/work/' + seed.id); await c.wait('document.querySelector("[role=alert]")');
      assert(!(await c.evaluate('[...document.querySelectorAll("a")].map(x=>x.href)')).includes(seed.files[1].url));
      await screenshot('old-person-forbidden');
      return response;
    });
    await scenario('S07', ['A10'], '重复回填409且不多发个人卡', async () => {
      await control({ actor: 'construction-group' });
      const before = await state(), r = await api(endpoint(), complete()), after = await state();
      assert.equal(r.status, 409); assert.deepEqual(after.data, before.data); assert.deepEqual(after.messages, before.messages);
      return { status: r.status, cards: after.messages.length };
    });
    await scenario('S08', ['A06'], '后续资料改变不污染历史转派快照', async () => {
      await control({ mutateBriefing: true });
      const r = await api(endpoint()); assert.equal(r.status, 200);
      assert.equal(r.data.debugProjectListUrl, seed.files[1].url);
      await navigate(); await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      assert((await c.evaluate('[...document.querySelectorAll("a")].map(x=>x.href)')).includes(seed.files[1].url));
      return r.data;
    });
    const invalids = [
      ['S09', '缺人员', { staffId: undefined }],
      ['S10', '缺资料', { debugProjectListId: undefined }],
      ['S11', '施工目录文件', () => ({ debugProjectListId: seed.construction[0].id })],
      ['S12', '未知资料名称', { debugProjectListId: 'unknown.pdf' }],
      ['S13', '伪URL冒充文件ID', { debugProjectListId: 'https://invalid.example/forged.pdf' }],
      ['S14', '额外客户端URL字段', { debugProjectListUrl: 'https://invalid.example/forged.pdf' }],
    ];
    for (const [id, name, changes] of invalids) await scenario(id, ['A05', 'A10'], name + '拒绝且无写入/发卡', async () => {
      await reset(); const before = await state();
      const r = await api(endpoint(), complete(typeof changes === 'function' ? changes() : changes)), after = await state();
      assert.equal(r.status, 400); assert.deepEqual(after.data, before.data); assert.deepEqual(after.messages, before.messages);
      return { status: r.status, message: r.data };
    });
    await scenario('S15', ['A10'], '非群成员读写403，页面无资料泄漏', async () => {
      await reset(); await control({ actor: 'outsider' }); const before = await state();
      assert.equal((await api(endpoint())).status, 403); assert.equal((await api(endpoint(), complete())).status, 403);
      await navigate(); await c.wait('document.querySelector("[role=alert]")');
      assert.equal(await c.evaluate('document.querySelectorAll("[role=combobox]").length'), 0);
      const after = await state(); assert.deepEqual(after.data, before.data); assert.equal(after.messages.length, 1);
      await screenshot('nonmember-forbidden');
    });
    for (const [id, options, title] of [
      ['S16', { revision: true }, '版本变化'],
      ['S17', { expireSource: true }, '原人员变化导致过期'],
    ]) await scenario(id, ['A10'], title + '页面过期且拒绝提交', async () => {
      await pending(); await control(options); const before = await state();
      const r = await api(endpoint(), complete()); assert.equal(r.status, 409);
      await navigate(); await c.wait('document.body.innerText.includes("工单已变更")');
      assert.equal(await c.evaluate('document.querySelectorAll("[role=combobox]").length'), 0);
      assert.equal(await c.evaluate('document.querySelectorAll("a").length'), 0);
      assert.deepEqual((await state()).data, before.data);
      return r;
    });
    await scenario('S18', ['A10'], '旧revision参数409且零写入', async () => {
      await reset(); const before = await state(), r = await api(endpoint(), complete({ revision: 0 }));
      assert.equal(r.status, 409); assert.deepEqual((await state()).data, before.data); return r;
    });
    for (const [id, action, title, status] of [
      ['S19', { failDirectory: true }, '目录读取失败', 503],
      ['S20', { revoke: true }, '准入撤销', 400],
      ['S21', { failCas: true }, '事务待办CAS失败', 409],
      ['S22', { revision: true }, 'HTTP版本冲突', 409],
    ]) await scenario(id, ['A10', 'A11'], title + '保留页面输入/完整回滚/无多卡', async () => {
      await pending(); await choose(); await control(action); const before = await state();
      await submit(); await c.wait('document.querySelector("form [role=alert]")');
      assert((await c.evaluate('document.querySelector(\'[aria-label="新的外部调试服务商"]\').textContent')).includes('外部承接人'));
      assert((await c.evaluate('document.querySelector(\'[aria-label="调试交底资料"]\').textContent')).includes(seed.files[1].name));
      assert(!(await c.evaluate('document.body.innerText')).includes('调试服务商已回填为'));
      const after = await state();
      assert.equal(after.traffic.filter(x => x.method === 'POST').at(-1).status, status);
      assert.deepEqual(after.data, before.data); assert.deepEqual(after.messages, before.messages);
      await screenshot(id + '-failure-retains-input');
      if (action.failDirectory) {
        await control({ restoreDirectory: true }); await submit();
        await c.wait('document.body.innerText.includes("调试服务商已回填为")');
        assert.equal((await state()).messages.length, 2);
      }
      return { status, cardsBeforeRetry: after.messages.length };
    });
    await scenario('S23', ['A09'], '未绑定账号完成保留执行链接且无个人send', async () => {
      await pending({ bound: false }); await choose(); await submit();
      await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      const s = await state(); assert.equal(s.messages.length, 1);
      assert.equal(s.sends.filter(x => x.args[3] === 'user_id').length, 0);
      assert((await c.evaluate('document.querySelector("input[type=url]").value')).includes('/m/work/' + seed.id));
      assert(s.data.dly_ticket_log.some(x => x.content.includes('转交执行工单链接')));
      await screenshot('unbound-completed');
      return { cards: s.messages.length, personalSends: 0 };
    });
    for (const width of [320, 390, 1280]) await scenario('S24-' + width, ['A12'], width + '宽度真实选择/填写/完成无整页横向溢出', async () => {
      await c.send('Emulation.setDeviceMetricsOverride', { width, height: width > 1000 ? 900 : 844, deviceScaleFactor: 1, mobile: false });
      await pending({ longTitle: true }); await choose();
      const measure = await c.evaluate(`({width:innerWidth,scroll:document.documentElement.scrollWidth,
        submit:document.querySelector('button[type=submit]').getBoundingClientRect().toJSON(),
        controls:[...document.querySelectorAll('[role=combobox]')].map(x=>x.getBoundingClientRect().toJSON())})`);
      assert(measure.scroll <= measure.width, JSON.stringify(measure));
      for (const r of measure.controls) { assert(r.left >= 0 && r.right <= width); assert(r.height >= 32); }
      await screenshot('pending-' + width);
      await submit(); await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      assert(await c.evaluate('document.documentElement.scrollWidth<=innerWidth'));
      await screenshot('completed-' + width);
      return measure;
    });
    await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await scenario('S25', ['A02', 'A10', '03-read-recovery'], '首次GET503同页重新读取恢复，读取期间禁重复且零写入', async () => {
      await reset({ failNextGet: true }); const before = await state();
      await navigate(); await assertReadFailure();
      const failed = await state(); assert.equal(failed.traffic.at(-1).status, 503);
      assert.deepEqual(failed.data, before.data); assert.deepEqual(failed.messages, before.messages);
      await screenshot('S25-initial-get-failed');
      await control({ getDelayMs: 350 }); await reread();
      await c.wait(`${readButton}?.disabled`);
      await c.wait('document.querySelector(\'[aria-label="新的外部调试服务商"]\')');
      await c.wait(`!${readButton}.disabled`);
      const recovered = await state(); assert.deepEqual(recovered.data, before.data); assert.equal(recovered.messages.length, 1);
      assert.equal(recovered.traffic.filter(x => x.method === 'POST').length, 0);
      await screenshot('S25-same-page-recovered');
      recoveryEvidence('S25', { failed, recovered });
      return { http: recovered.traffic.map(x => [x.method, x.status]), cards: recovered.messages.length, duplicateReadDisabled: true };
    });
    await scenario('S26', ['A03', 'A04', 'A10', '03-read-recovery'], '填写后GET失败隐藏旧资料，同页重读保留选择再共同提交', async () => {
      await pending(); await choose(); const before = await state();
      await control({ failNextGet: true, getDelayMs: 350 }); await reread();
      await c.wait(`${readButton}?.disabled`); const readBusyControls = await assertBusyControls(); await assertReadFailure();
      const failed = await state(); assert.deepEqual(failed.data, before.data); assert.deepEqual(failed.messages, before.messages);
      await screenshot('S26-selected-get-failed');
      await reread(); await c.wait(`${readButton}?.disabled`);
      await c.wait('document.querySelector(\'[aria-label="新的外部调试服务商"]\')');
      assert((await c.evaluate('document.querySelector(\'[aria-label="新的外部调试服务商"]\').textContent')).includes('外部承接人'));
      assert((await c.evaluate('document.querySelector(\'[aria-label="调试交底资料"]\').textContent')).includes(seed.files[1].name));
      assert.equal(await c.evaluate('document.querySelector("button[type=submit]").disabled'), false);
      await screenshot('S26-recovered-input-preserved');
      await submit(); await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      const completed = await state();
      assert.equal(completed.traffic.filter(x => x.method === 'POST').length, 1);
      assert.equal(completed.data.dly_ticket[0].deliveryRevision, 2);
      assert.equal(completed.data.dly_ticket[0].deliveryFields.debugProjectListUrl, seed.files[1].url);
      assert.equal(completed.messages.length, 2); assertCompletionLogs(before, completed);
      recoveryEvidence('S26', { failed, completed });
      return { cards: completed.messages.length, posts: 1, choiceRetained: true, revision: 2, readBusyControls };
    });
    await scenario('S27', ['A04', 'A06', 'A08', 'A10', '03-read-recovery'], 'POST成功后GET503明确成功且不提供再提交，重读完成快照无额外卡', async () => {
      await pending(); await choose();
      await control({ failGetAfterPost: true, getDelayMs: 350, postDelayMs: 350 });
      const before = await state(); await submit();
      await c.wait(`${readButton}?.disabled`);
      const postBusyControls = await assertBusyControls();
      await assertReadFailure(true);
      const failed = await state();
      assert.equal(failed.traffic.filter(x => x.method === 'POST').length, 1);
      assert.equal(failed.traffic.find(x => x.method === 'POST').status, 200);
      assert.equal(failed.traffic.at(-1).status, 503);
      assert.equal(failed.data.dly_ticket[0].deliveryFields.debugProjectListUrl, seed.files[1].url);
      assert.equal(failed.data.dly_ticket[0].deliveryRevision, 2); assert.equal(failed.messages.length, 2);
      assertCompletionLogs(before, failed);
      await screenshot('S27-post-success-get-failed');
      await reread(); await c.wait(`${readButton}?.disabled`);
      await c.wait('document.body.innerText.includes("调试服务商已回填为")');
      assert((await c.evaluate('[...document.querySelectorAll("a")].map(x=>x.href)')).includes(seed.files[1].url));
      assert.equal(await c.evaluate('document.querySelectorAll("button[type=submit]").length'), 0);
      const recovered = await state();
      assert.deepEqual(recovered.data, failed.data); assert.deepEqual(recovered.messages, failed.messages);
      assert.equal(recovered.traffic.filter(x => x.method === 'POST').length, 1);
      await screenshot('S27-recovered-completed-snapshot');
      recoveryEvidence('S27', { failed, recovered });
      return { posts: 1, cards: recovered.messages.length, completionSnapshot: recovered.traffic.at(-1).result, dataUnchangedByReread: true, postBusyControls };
    });
    report.runtimeExceptions = c.events.filter(x => x.method === 'Runtime.exceptionThrown');
    report.finishedAt = new Date().toISOString(); save();
    console.log(JSON.stringify(report.counts));
  } finally { await c.close(); }
  if (report.counts.failed) process.exitCode = 1;
})().catch(e => { report.fatalError = e.stack; save(); console.error(e); process.exitCode = 1; });
