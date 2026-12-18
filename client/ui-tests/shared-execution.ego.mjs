import { logger } from '@lark-apaas/client-toolkit/logger';
// Run with ego-browser nodejs -e "await import('file:///ABSOLUTE_PATH/shared-execution.ego.mjs')".
// DOM/protocol only: no native mouse, focus stealing or production requests.
const assert = (await import('node:assert/strict')).default;
const name = 'production candidate pc execution verification';
const found = (await listTaskSpaces()).find(space => space.name === name);
const task = found ? await useTaskSpace(name) : await createTaskSpace(name);
const pages = await task.pages();
const page = pages.length ? task.page(pages.at(-1).label) : await task.newPage();
const results = [];
const run = Date.now();
const text = () => page.evaluate(() => document.body.textContent);
const waitText = value => page.waitForFunction(value => document.body.textContent.includes(value), value, { timeout: 10000 });
const go = async scene => {
  await page.goto(`http://127.0.0.1:5200/?scene=${scene}&run=${run}`);
  await waitText('交付执行记录');
};
const clean = () => page.evaluate(() => { window.gets = []; window.posts = []; window.puts = []; });
const posts = () => page.evaluate(() => window.posts.length);
const puts = () => page.evaluate(() => window.puts.length);
const clickNode = label => page.evaluate(label => {
  const target = [...document.querySelectorAll('button')].find(button => button.textContent.trim().includes(label));
  if (!target || target.disabled) throw Error('不可点击节点：' + label);
  target.click();
}, label);

await go('construction-submitted');
await assert.equal(await page.evaluate(() => document.body.innerText.includes('施工执行情况')), false);
await assert.equal(await page.evaluate(() => document.body.innerText.includes('施工资料已提交')), false);
assert.match(await text(), /签到已完成/);
assert.match(await text(), /现场全景照\.png/);
assert.match(await text(), /施工检查清单\.pdf/);
assert.match(await text(), /施工提交记录/);
assert.match(await text(), /已退回/);
assert.match(await text(), /已通过/);
await clickNode('施工过程影像');
await waitText('施工清单没有需要拍照的过程项目');
assert.doesNotMatch(await text(), /隐蔽工程随工记录表|完成比例%|当日进度说明/);
await clickNode('签到');
await waitText('已签到');
assert.match(await text(), /原始签到/);
assert.equal(await page.evaluate(() => window.checkinMounts), 0);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].length), 0);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent.includes('提交施工资料'))), false);
assert.equal(await posts(), 0);
assert.equal(await puts(), 0);
results.push('施工已提交：共用H5组件、资料/提交记录/两次审核/签到历史/附件可见，无填写签到上传提交');

await clean();
await go('construction-in-progress');
await assert.equal(await page.evaluate(() => document.body.innerText.includes('当前施工资料仅可查看')), false);
assert.match(await text(), /签到已完成/);
assert.match(await text(), /施工前现场现状图/);
assert.equal(await page.evaluate(() => window.checkinMounts), 0);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].length), 0);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent.includes('提交施工资料'))), false);
assert.equal(await posts(), 0);
assert.equal(await puts(), 0);
results.push('施工执行中：签到与节点资料可见，无办理动作或写入');

await clean();
await go('construction-not-started');
await assert.equal(await page.evaluate(() => document.body.innerText.includes('施工执行情况')), false);
await waitText('尚未预约');
assert.match(await text(), /预约上门未完成/);
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/construction/tickets/'))), true);
assert.equal(await posts(), 0);
results.push('施工未开始：显示未完成节点，不提供预约或签到动作');

await clean();
await go('construction-skipped');
await clickNode('施工');
await waitText('本工单无需施工');
assert.match(await text(), /无需办理 · 状态：无需/);
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/construction/tickets/') || url.includes('/briefing/'))), false);
assert.equal(await page.evaluate(() => window.checkinMounts), 0);
results.push('施工无需：独立空态，不请求施工或交底资料');

await go('construction-error');
await waitText('施工执行资料读取失败');
assert.match(await text(), /项目交底读取失败/);
assert.match(await text(), /施工执行资料读取失败/);
assert.match(await text(), /重试/);
assert.equal(await posts(), 0);
results.push('施工加载失败：权限错误可区分并保留重试');

await clean();
await go('debugging-completed');
await waitText('调试执行情况');
await waitText('协助调试');
await waitText('2026-12-17 09:00—10:30');
await waitText('协助人员');
await waitText('调试回单已提交');
assert.match(await text(), /历次执行记录（2）/);
assert.match(await text(), /第一次签到照片\.png/);
assert.match(await text(), /第一次签退照片\.png/);
const debugGroup = await page.evaluate(() => {
  const sections = [...document.querySelectorAll('section')];
  const debug = sections.find(section => section.querySelector('h3')?.textContent === '调试');
  const assist = sections.find(section => section.querySelector('h3')?.textContent === '协助调试');
  return {
    debug: debug?.textContent ?? '',
    assist: assist?.textContent ?? '',
    debugHasAssistHours: debug?.textContent.includes('2026-12-17 09:00—10:30') ?? false,
    assistHasMainRecord: assist?.textContent.includes('保存调试草稿') ?? false,
  };
});
assert.equal(debugGroup.debugHasAssistHours, false);
assert.equal(debugGroup.assistHasMainRecord, false);
assert.match(debugGroup.debug, /调试回单已提交/);
assert.match(debugGroup.assist, /2026-12-17 09:00—10:30/);
await clickNode('回程打卡');
await waitText('已打卡');
assert.match(await text(), /回程打卡（回到驻点）/);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].length), 0);
assert.equal(await posts(), 0);
assert.equal(await puts(), 0);
results.push('调试完成：调试与协助调试分组、主调试记录与协助工时隔离、附件可见，无办理动作');

await go('debugging-returned');
await waitText('审核退回：现场核查资料不合格');
assert.match(await text(), /当前调试资料仅可查看/);
assert.equal(await posts(), 0);
results.push('调试退回：原因可见且只读，不触发写入');

await clean();
await go('debugging-not-started');
await clickNode('调试');
await waitText('当前仍在施工环节');
assert.match(await text(), /待施工完成后办理/);
assert.equal(await page.evaluate(() => window.checkinMounts), 0);
assert.equal(await posts(), 0);
results.push('调试未开始：待施工完成状态明确，不触发定位签到');

await clean();
await go('debugging-skipped');
await waitText('本工单无需调试');
assert.match(await text(), /无需办理 · 状态：无需/);
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/debugging/'))), false);
results.push('调试无需：独立空态，不请求调试资料');

await clean();
await go('acceptance-pending');
await waitText('验收资料提交');
await waitText('尚未流转到验收阶段');
assert.match(await text(), /已有验收附件\.pdf/);
assert.match(await text(), /待验收/);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('input[type=file]')].length), 0);
assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some(button => button.textContent === '提交')), false);
assert.equal(await posts(), 0);
results.push('验收未开始：适用任务/要求/办理人/附件可见，无上传提交');

await go('acceptance-complete');
await waitText('已完成');
assert.match(await text(), /验收附件\.pdf/);
assert.match(await text(), /提交时间/);
assert.equal(await posts(), 0);
results.push('验收完成：提交附件和完成状态可见，仍只读');

await clean();
await go('acceptance-none');
await waitText('本工单无需独立验收');
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/acceptance/manager/'))), false);
results.push('验收无需：独立空态，不请求验收任务');

await go('acceptance-offline-ours');
await waitText('线下验收－我方模板由调试回单承载');
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/acceptance/manager/'))), false);
results.push('验收我方模板：明确由调试回单承载，不启动独立验收');

await go('acceptance-error');
await waitText('工单来源信息读取失败');
assert.match(await text(), /重试/);
assert.equal(await page.evaluate(() => window.gets.some(url => url.includes('/acceptance/manager/'))), false);
results.push('验收来源失败：读取失败与空态区分，不误判为无需');

await go('acceptance-denied');
await waitText('验收任务尚未启动');
assert.equal(await posts(), 0);
results.push('验收无权限：接口403显示错误，不降级成空态或提交');

await page.cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
await go('construction-submitted');
await assert.equal(await page.evaluate(() => document.body.innerText.includes('施工执行情况')), false);
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
results.push('375px窄屏：施工共用组件无横向溢出');
const { fileURLToPath } = await import('node:url');
await page.screenshot({ path: fileURLToPath(new URL('./shared-execution-375.png', import.meta.url)) });

logger.info(JSON.stringify({ passed: results.length, results }, null, 2));
// Finish in a fresh round after inspecting the result.
