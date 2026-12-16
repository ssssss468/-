const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const workspace = 'D:/workbuddy数据/艾服务开发';
const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8')).data;
const production = JSON.parse(fs.readFileSync(__dirname + '/production-after.json', 'utf8'));
assert.equal(release.status, 'finished');
assert.deepEqual(release.error_logs, []);
assert.equal(production.release.commit, release.commit_id);
const marker = '建单网格关联项目子系统正式上线';
const note = `需施工需调试的正式新单建单成功即按服务地址通知本单网格员个人，负责项目及正式子系统关联；顶部突出服务地址、可看整单，本人网格项目唯一地址匹配默认选中待确认、多项列建议。支持任务内正式项目及子系统新建、逐项正式ParkCode回填，空码不猜造。施工派单撤销调试服务商/人员及调试交底填写，保留施工事项及历史资料。施工前/期间可关联，保留施工与审批执行门禁、调试提前暂存及外部交底；存量群任务不迁移不重发。release${release.release_id} finished @${release.commit_id}，error_logs=[]。合并最新ab8e375后131项服务回归、双端类型/全仓lint/正式来源检查/Nest199/Vite、主DOM26项、派单7项及独立最终5项通过；独立审查1P1/2P2均修复复验。生产资源/旧任务/派单完成页只读回查通过，064施工revision10与角色保留。未实发新单通知、未创建正式Base档案或办理跨账号接力，真实收卡及新建回写未据此完成。在线副本未同步。`;
function writeChecked(filename, original, updated) {
  if (updated === original) return;
  if (fs.readFileSync(filename, 'utf8') !== original) throw Error(`文件被并发更新，停止写入：${filename}`);
  fs.writeFileSync(filename, updated);
}
const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
const baseline = fs.readFileSync(baselinePath, 'utf8');
let version = baseline.match(/> (v3\.\d+) 修订[^\n]*建单网格关联项目子系统正式上线/)?.[1] ?? null;
if (!baseline.includes(marker)) {
  version = 'v3.' + (Math.max(...[...baseline.matchAll(/v3\.(\d+)/g)].map(match => Number(match[1]))) + 1);
  let updated = baseline.replace('# 艾服务系统总基线\n', `# 艾服务系统总基线\n\n> ${version} 修订（2026-12-16，${marker}）：${note}\n`);
  const section = '## 4. 交付流程与状态解释';
  updated = updated.replace(section, section + `\n\n### 2026-12-16正式生效：建单网格关联（${version}）\n\n${note}\n\n正式规格与7票在独立树ais-grid-association-on-create的.scratch/grid-association-on-create；此段为本场景当前实施状态，覆盖下文v3.94规格阶段状态，原历史决定保留追溯。\n`);
  const tableHeader = '| 日期 | 版本 | 会话 | 更新内容 | Release/Commit | 验证边界 |\n|---|---|---|---|---|---|';
  assert(updated.includes(tableHeader));
  updated = updated.replace(tableHeader, tableHeader + `\n| 2026-12-16 | ${version} | 用户派单开发及测试 | ${marker}，正式新单通知本网格员、限定项目与子系统创建/关联、施工派单仅施工、提前准备与执行保护 | ${release.release_id} finished @${release.commit_id.slice(0, 7)} | 131服务、38DOM及工程、生产只读通过；真实个人收卡/正式Base新建回写/跨账号未实测，在线未同步 |`);
  writeChecked(baselinePath, baseline, updated);
}
const agentsPath = path.join(workspace, 'AGENTS.md');
const agents = fs.readFileSync(agentsPath, 'utf8');
if (!agents.includes(marker)) {
  writeChecked(agentsPath, agents, agents.replace('# 艾服务开发工作区 · 跨会话共享入口（所有会话必读）',
    `# 艾服务开发工作区 · 跨会话共享入口（所有会话必读）\n\n**${marker}（2026-12-16）**：${note} 正式目录C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create，索引.workbuddy/tasks/建单网格关联项目子系统-规格与任务索引-2026-12-16.md。下方“未开发”条目是历史规格阶段，当前状态以本条及release/verification为准。\n`));
}
const indexPath = path.join(workspace, '.workbuddy/tasks/建单网格关联项目子系统-规格与任务索引-2026-12-16.md');
const index = fs.readFileSync(indexPath, 'utf8');
writeChecked(indexPath, index, index.replace(/^Execution: .+$/m, 'Execution: released-isolated-verified-production-readonly-verified')
  + (index.includes(marker) ? '' : `\n## ${marker}\n\n${note}\n\n原“仅规格/未开发”取证段保留历史，实施派单、服务与DOM、审查、主线兼容、生产回读和发布状态均以正式目录最新记录为准。\n`));
const handoffPath = path.resolve(__dirname, '../../docs/交付工单研发交接.md');
const handoff = fs.readFileSync(handoffPath, 'utf8');
if (!handoff.includes(marker)) {
  const updated = handoff.replace(/^# 艾服务交付工单研发交接\r?\n/,
    match => match + `\n> ${marker}：${note} 正式记录.scratch/grid-association-on-create。\n`);
  assert(updated.includes(marker));
  writeChecked(handoffPath, handoff, updated);
}
const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
const html = fs.readFileSync(htmlPath, 'utf8');
const htmlId = 'grid-association-on-create-20261216';
if (!html.includes(`id="${htmlId}"`)) {
  const boundary = html.indexOf('</style>');
  assert(boundary >= 0);
  const section = `<section id="${htmlId}"><h2>需施工需调试：建单即交本网格员关联（2026-12-16，已上线）</h2><p>${note}</p><ol><li>建单成功后，按服务地址匹配本网格员个人接收关联卡，无需等待施工派单。</li><li>打开关联页，顶部核对服务地址，查看整单。本人网格项目按地址给出建议，唯一默认选中仍须确认；支持新建正式项目。</li><li>确认项目后，可在施工前或期间关联或新建该项目正式子系统，显示正式ParkCode并保存回填；未取得编码如实为空。</li><li>施工派单只收集施工人员、施工清单及施工交底；调试人员和调试交底不在本页填写，已有历史资料保留。</li><li>提前关联及调试准备暂存不代表可执行调试；正式施工、审批和编码回填门禁继续生效。</li></ol></section>`;
  writeChecked(htmlPath, html, html.slice(0, boundary + 8) + section + html.slice(boundary + 8));
}
fs.writeFileSync(__dirname + '/doc-sync.json', JSON.stringify({ at: new Date().toISOString(), version, marker,
  release: release.release_id, onlineSynced: false, source: 'local baseline; derived HTML updated from baseline decision' }, null, 2));
console.log({ version, localDocumentsUpdated: true, onlineSynced: false });
