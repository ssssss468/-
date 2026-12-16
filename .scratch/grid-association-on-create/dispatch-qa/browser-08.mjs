import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('grid-association-dispatch-qa-20261216');
const page = task.page('p1');
const checks=[];
const check=(condition,label)=>{assert.ok(condition,label);checks.push(label)};
check(await page.evaluate(()=>!document.querySelector('form').textContent.includes('调试')), '适用需调试工单表单无调试人员及调试交底');
check(await page.evaluate(()=>!!document.querySelector('[role="alert"]')&&document.querySelector('#construction-checklist').value==='https://example.test/budget'&&document.querySelector('form').textContent.includes('隔离施工人员')&&document.querySelector('form').textContent.includes('隔离施工交底.pdf')), '409失败保留施工填写和已选项');
await page.evaluate(() => document.querySelector('form').requestSubmit());
await page.waitForFunction(() => document.body.textContent.includes('服务商已确认并回填工单'));
check(await page.evaluate(()=>!document.body.textContent.includes('调试服务商')&&!document.body.textContent.includes('调试交底')), '提交完成态只显示施工结果');
const state=JSON.parse((await page.fetch('/qa/state')).body);
assert.equal(state.requests.length,2);
for(const request of state.requests){
  assert.equal(request.constructionProviderId,'55555555-5555-4555-8555-555555555555');
  assert.equal(request.constructionStaffId,'22222222-2222-4222-8222-222222222222');
  assert.equal(request.constructionProjectList,'隔离施工交底.pdf');
  check(!Object.keys(request).some(key=>key.startsWith('debug')), '页面提交不发送任何调试字段');
}
await page.reload();
await page.waitForFunction(() => document.body.textContent.includes('服务商已确认并回填工单'));
check(await page.evaluate(()=>document.body.textContent.includes('隔离施工人员')&&document.body.textContent.includes('隔离施工交底.pdf')), '刷新后施工结果仍回显');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth), '390px手机宽度不横向溢出');
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/dispatch-qa/results.json',JSON.stringify({scope:'真实ProviderAssignmentPage组件，隔离HTTP响应，非生产办理',checks,requests:state.requests,limitation:'首轮409隔离响应为顶层message，因此页面显示兜底错误；已修fixture为真实error.message结构，实际服务错误契约未变'},null,2));
console.log(JSON.stringify({checks}));
