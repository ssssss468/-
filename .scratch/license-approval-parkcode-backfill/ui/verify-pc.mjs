import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('parkcode-ui-20261216');
const page = task.page('p1');
const results = [];
const check = (value, label) => { assert.ok(value, label); results.push(label); };
const base = 'http://127.0.0.1:5224';
const read = () => page.evaluate(() => {
  const field = document.querySelector('[data-detail-field="关联子系统"]');
  return {text: field?.querySelector('dd')?.textContent, rows: [...(field?.querySelectorAll('li') ?? [])].map(row => row.textContent)};
});
await page.goto(base + '/pc');
await page.waitForFunction(() => !!document.querySelector('[data-detail-field="关联子系统"]'));
console.log(await page.snapshot());
await page.evaluate(() => window.fixture.pcReset());
await page.reload();
await page.waitForFunction(() => document.body.textContent.includes('MAIN-PC-01'));
const original = await read();
check(original.rows.length === 2, 'PC工单信息显示两个独立子系统');
check(original.rows[0].includes('MAIN-PC-01'), 'PC主子系统显示正式编码');
check(original.rows[1].includes('未取得') && original.rows[1].includes('SOURCE-PC-02'), 'PC缺正式码时来源码独立待核实');
await page.goto(base + '/provider/pc-fixture');
await page.waitForFunction(() => document.body.textContent.includes('查看工单'));
console.log(await page.snapshot());
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '查看工单').click());
await page.waitForFunction(() => !!document.querySelector('[data-detail-field="关联子系统"]'));
const popup = await read();
check(JSON.stringify(original) === JSON.stringify(popup), '实际PC工单信息与实际查看工单弹窗共用同一显示结果');
check(await page.evaluate(() => window.fixture.calls.some(call => call.url.endsWith('/details')) &&
  !window.fixture.calls.some(call => call.url.includes('/delivery/tickets/'))), '查看弹窗保持自身详情读取权限入口');
await page.evaluate(() => document.querySelector('[data-slot="dialog-close"]').click());
await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
await page.evaluate(() => {
  const document = window.fixture.pcLoad();
  document.subsystems[0].parkcode = 'APPROVED-MAIN';
  document.subsystems[1].parkcode = 'APPROVED-SECOND';
  document.revision++;
  window.fixture.pcSave(document);
});
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '查看工单').click());
await page.waitForFunction(() => document.body.textContent.includes('APPROVED-MAIN'));
const reopened = await read();
check(reopened.rows[0].includes('APPROVED-MAIN') && reopened.rows[1].includes('APPROVED-SECOND'), '实际弹窗重开显示回填后两项目标最新编码');
check(!reopened.text.includes('MAIN-PC-01'), '实际弹窗不保留旧正式值');
await page.evaluate(() => document.querySelector('[data-slot="dialog-close"]').click());
await page.waitForFunction(() => !document.querySelector('[role=dialog]'));
await page.goto(base + '/pc');
await page.waitForFunction(() => document.body.textContent.includes('APPROVED-MAIN'));
check(JSON.stringify(await read()) === JSON.stringify(reopened), 'PC详情重新进入读取与弹窗一致的新正式编码');
await page.evaluate(() => { const document = window.fixture.pcLoad(); document.subsystems = []; document.revision++; window.fixture.pcSave(document); });
await page.reload();
await page.waitForFunction(() => !!document.querySelector('[data-detail-field="关联子系统"]'));
check((await read()).text.includes('尚未关联子系统'), '实际PC详情无关联子系统空态明确');
await page.goto(base + '/provider/pc-fixture');
await page.waitForFunction(() => document.body.textContent.includes('查看工单'));
await page.evaluate(() => [...document.querySelectorAll('button')].find(button => button.textContent === '查看工单').click());
await page.waitForFunction(() => !!document.querySelector('[data-detail-field="关联子系统"]'));
check((await read()).text.includes('尚未关联子系统'), '实际查看弹窗无关联子系统空态一致');
const sourceEvidence = {
  pcCaller: 'client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx',
  popupCaller: 'client/src/delivery/ProviderAssignmentDetails.tsx',
  shared: 'client/src/delivery/DeliveryReadonlyFields.tsx',
};
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-parkcode-backfill/aiservice-src/.scratch/license-approval-parkcode-backfill/ui/pc-results.json',
  JSON.stringify({at: new Date().toISOString(), count: results.length, scope: '实际PC两个调用入口，隔离API边界', sourceEvidence, results, original, popup, reopened}, null, 2));
console.log(JSON.stringify({count: results.length, results}));
