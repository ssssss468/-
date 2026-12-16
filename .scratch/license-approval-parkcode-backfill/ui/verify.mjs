import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('parkcode-ui-20261216');
const page = task.page('p1');
const results = [];
const check = (value, label) => { assert.ok(value, label); results.push(label); };
const base = 'http://127.0.0.1:5224';
await page.goto(base);
await page.waitForFunction(() => document.querySelectorAll('tr[data-row-key]').length === 6);
console.log(await page.snapshot());
const initial = await page.evaluate(() => ({
  completed: document.querySelector('tr[data-row-key="completed"]').textContent,
  retries: ['completed', 'missing', 'conflict', 'blocked', 'partial', 'pending'].map(id => ({
    id, retry: [...document.querySelector(`tr[data-row-key="${id}"]`).querySelectorAll('button')].some(button => button.textContent === '重试回填'),
  })),
}));
check(initial.completed.includes('NEW-completed') && initial.completed.includes('已回填'), '授权列表显示正式编码及已回填状态');
for (const row of initial.retries) check(row.retry === ['missing', 'conflict', 'blocked', 'partial'].includes(row.id), row.id + '状态重试入口准确');
await page.evaluate(() => [...document.querySelector('tr[data-row-key="missing"]').querySelectorAll('button')].find(button => button.textContent === '查看').click());
await page.waitForFunction(() => document.querySelector('.ant-modal-body')?.textContent.includes('SUBMIT-OLD'));
console.log(await page.snapshot());
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('提交时车场编码')), '授权详情保留提交时编码');
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('当前正式车场编码')), '授权详情区分当前正式编码');
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('instance-missing')), '详情显示来源审批实例');
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('最近处理时间')), '详情显示回填处理时间');
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('延期第1项') && document.querySelector('.ant-modal-body').textContent.includes('EXT-NEW')), '主项及延期项逐行显示编码结果');
await page.evaluate(() => {
  window.fixture.failRetry = true;
  [...document.querySelector('.ant-modal-body').querySelectorAll('button')].find(button => button.textContent === '重试回填').click();
});
await page.waitForFunction(() => document.body.textContent.includes('隔离重试失败'));
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('提交时车场编码')), '回填重试失败保留申请详情');
await page.evaluate(() => [...document.querySelector('.ant-modal-body').querySelectorAll('button')].find(button => button.textContent === '重试回填').click());
await page.waitForFunction(() => document.querySelector('.ant-modal-body')?.textContent.includes('NEW-missing'));
check(await page.evaluate(() => ![...document.querySelector('.ant-modal-body').querySelectorAll('button')].some(button => button.textContent === '重试回填')), '成功后详情刷新且不重复提供重试');
await page.evaluate(() => [...document.querySelector('.ant-modal-footer').querySelectorAll('button')].find(button => button.textContent.replace(/\s/g, '') === '关闭').click());
await page.waitForFunction(() => !document.querySelector('.ant-modal-wrap') || document.querySelector('.ant-modal-wrap').style.display === 'none');
check(await page.evaluate(() => document.querySelector('tr[data-row-key="missing"]').textContent.includes('NEW-missing')), '列表同步显示重试后正式编码');
await page.evaluate(() => [...document.querySelector('tr[data-row-key="missing"]').querySelectorAll('button')].find(button => button.textContent === '查看').click());
await page.waitForFunction(() => document.querySelector('.ant-modal-body')?.textContent.includes('NEW-missing'));
check(await page.evaluate(() => document.querySelector('.ant-modal-body').textContent.includes('SUBMIT-OLD')), '关闭重开保留原申请值与当前值');
await page.goto(base + '/?mobile');
await page.waitForFunction(() => document.body.textContent.includes('MAIN-01'));
await page.cdp('Emulation.setDeviceMetricsOverride', {width: 375, height: 812, deviceScaleFactor: 1, mobile: true});
check(await page.evaluate(() => document.body.textContent.includes('主子系统') && document.body.textContent.includes('MAIN-01')), 'H5详情显示主子系统正式编码');
check(await page.evaluate(() => document.body.textContent.includes('第二子系统') && document.body.textContent.includes('未取得')), '多子系统独立显示缺码');
check(await page.evaluate(() => document.body.textContent.includes('来源ParkCode（待核实）') && document.body.textContent.includes('SOURCE-02')), '来源编码独立标注待核实');
check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '375宽度无整体横向溢出');
await page.goto(base + '/?legacy');
await page.waitForFunction(() => document.body.textContent.includes('主子系统'));
check(await page.evaluate(() => document.body.textContent.includes('主子系统、第二子系统') && !document.body.textContent.includes('[object Object]')), '旧名称数组响应保持兼容');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-license-parkcode-backfill/aiservice-src/.scratch/license-approval-parkcode-backfill/ui/results.json',
  JSON.stringify({at: new Date().toISOString(), scope: '实际LicensePage和WorkInfoDetails组件，隔离API边界', count: results.length, results}, null, 2));
console.log(JSON.stringify({count: results.length, results}));
