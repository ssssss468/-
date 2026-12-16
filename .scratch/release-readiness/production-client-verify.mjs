const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs/promises');
const task = await useTaskSpace('ais-release-readiness-20261216');
const page = task.page('p1');
await page.evaluate(() => {
  const tab=[...document.querySelectorAll('[role="tab"]')].find(e=>e.textContent.includes('工单信息'));
  tab.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0}));
  tab.click();
});
await page.waitForFunction(() => document.querySelector('[data-detail-field="合同名称"]'), undefined, {timeout:15000});
const dom = await page.evaluate(() => ({
  fields:[...document.querySelectorAll('[data-detail-field]')].map(e=>e.getAttribute('data-detail-field')),
  script:[...document.scripts].map(s=>s.src).find(src=>src.includes('/app_17jva2s4uvj/') && src.includes('/client/assets/')),
}));
assert.ok(dom.script.includes('/06e26ce48f64e6d485549261d216a4231af29997/'));
assert.ok(dom.fields.includes('销售合同') && dom.fields.includes('合同名称') && dom.fields.includes('项目负责人'));
assert.ok(!dom.fields.includes('经纬度'));
const response=await fetch(dom.script);
assert.ok(response.ok);
const source=await response.text();
const markers={
  acceptanceConflict:source.includes('保留本次填写，按新版本继续'),
  taskCreationStorage:source.includes('ais-grid-creation:'),
  contractName:source.includes('合同名称'),
};
assert.ok(Object.values(markers).every(Boolean));
const result={at:new Date().toISOString(),commit:'06e26ce48f64e6d485549261d216a4231af29997',dom,markers,passed:true,productionWrites:0};
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness/results/production-client.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
