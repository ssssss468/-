const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const indexName = '手机办理字段精简-生产候选-2026-12-16.md';
const message = '手机办理字段精简已完成本地实现，未发布。首页卡片合同号移至完整详情，空联系人行隐藏。任务详情移除重复身份说明，摘要详情省略上方已展示的工单号、项目、地址和计划开始时间，空可选字段隐藏，工单标题及有值资料保留。施工调试移除重复教程，未保存、错误、权限和历史保留。合入主线首页与验收精简及网格提前关联增量。七项隔离真实组件浏览器检查、九项针对性测试、双端类型/lint/来源门禁/Nest199/Vite4970通过。签到前填写旧断言在原版源文件上同样失败，未改业务规则。真实手机、生产资源及全流程未验收。在线副本未同步。独立树ais-h5-production-cleanup，正式记录.scratch/h5-production-cleanup/verification.md。';
const marker = '手机办理字段精简生产候选（2026-12-16）';
const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline = fs.readFileSync(baselinePath, 'utf8');
if (!baseline.includes(marker)) {
  const versions = [...baseline.matchAll(/\bv3\.(\d+)\b/g)].map(m => Number(m[1]));
  const version = 'v3.' + (Math.max(...versions) + 1);
  const endOfTitle = baseline.indexOf('\n') + 1;
  baseline = baseline.slice(0, endOfTitle) + `\n> ${version} 修订，${marker}。${message}\n` + baseline.slice(endOfTitle);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  fs.writeFileSync(baselinePath, baseline);
  console.log('baseline ' + version);
}
fs.writeFileSync(path.join(workspace, '.workbuddy/tasks', indexName), `# ${marker}\n\n${message}\n\n详细验证记录为 C:/Users/AZP-G0568/.codex/worktrees/ais-h5-production-cleanup/aiservice-src/.scratch/h5-production-cleanup/verification.md。\n`);
for (const file of [path.join(workspace,'AGENTS.md'),path.join(workspace,'.workbuddy/memory/2026-12-16.md'),path.resolve('docs/交付工单研发交接.md')]) {
  const text = fs.existsSync(file) ? fs.readFileSync(file,'utf8') : '';
  if (!text.includes(marker)) fs.appendFileSync(file, `\n\n## ${marker}\n\n${message}\n共享索引为.workbuddy/tasks/${indexName}。\n`);
}
const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html = fs.readFileSync(htmlPath,'utf8');
if (!html.includes('h5-production-cleanup-20261216')) {
  const section = `<section id="h5-production-cleanup-20261216"><h2>${marker}</h2><p>${message}</p></section>`;
  html = html.includes('</main>') ? html.replace('</main>', section + '</main>') : html + section;
  fs.writeFileSync(htmlPath,html);
}
