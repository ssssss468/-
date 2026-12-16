const fs = require('node:fs');
const path = require('node:path');
const release = JSON.parse(fs.readFileSync(path.join(__dirname, 'release.json'), 'utf8').replace(/^\uFEFF/, '')).data;
if (release.status !== 'finished' || release.error_logs?.length) throw Error('Release not verified');
const workspace = 'D:/workbuddy数据/艾服务开发';
const note = `调试逐次到访01—04已上线：release${release.release_id} finished @${release.commit_id}，error_logs=[]。每次暂存保留本次完成说明、人员时间、任务与附件快照；按趟四点定位打卡、有痕补卡、协助人本人工时，H5/PC/审核共用历史。发布前保留最新实时节点状态及并发交底/派单等增量。9项专项、85项服务、13场景DOM/HTTP及类型/lint/Stylelint/Nest/Vite通过，生产页面和版本资源只读回验通过。05客户评价分支仍needs-info；生产完整现场定位/多账号/客户扫码未实测，未代填生产资料。`;
const baseline = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let text = fs.readFileSync(baseline, 'utf8');
const previous = text.match(/> 版本：v3\.(\d+)/);
if (!previous) throw Error('Missing baseline version');
const version = 'v3.' + (Number(previous[1]) + 1);
text = text.replace(previous[0], '> 版本：' + version);
text = text.replace('> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。', '> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。\n> ' + version + ' 修订（2026-12-16，调试逐次到访发布）：' + note);
text += '\n\n### 调试逐次到访正式发布（2026-12-16）\n\n' + note + '\n\n| 2026-12-16 | ' + version + ' | 用户明确发布 | 调试逐次快照/四点/补卡/协助工时上线 | release' + release.release_id + ' finished @' + release.commit_id + ' | 生产资源回读通过，真实现场全链未实测，在线基线副本未同步 |\n';
fs.writeFileSync(baseline, text);
const index = path.join(workspace, 'AGENTS.md');
fs.appendFileSync(index, '\n\n**调试逐次到访正式发布（2026-12-16）**：' + note + ' 代码及证据在`C:/Users/AZP-G0568/.codex/worktrees/ais-debug-visit-final2/aiservice-src/.scratch/debug-visit-records/`。上文未发布为历史阶段。\n');
for (const file of [path.resolve('docs/交付工单研发交接.md'), path.join(workspace, 'aiservice-src/docs/交付工单研发交接.md')]) {
  fs.appendFileSync(file, '\n\n## 调试逐次到访正式发布（2026-12-16）\n\n' + note + '\n');
}
const html = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let markup = fs.readFileSync(html, 'utf8');
markup = markup.replace('调试逐次到访记录（本地集成，待发布）', '调试逐次到访记录（已上线）');
markup = markup.replace('到访补卡与协助工时（本地集成，2026-12-16）', '到访补卡与协助工时（已上线，2026-12-16）');
markup = markup.replace('</html>', '<section id="debug-visit-live"><h2>调试逐次到访正式发布</h2><p>' + note + '</p></section></html>');
fs.writeFileSync(html, markup);
fs.writeFileSync(path.join(__dirname, 'publication.md'), '# 调试逐次到访发布\n\n' + note + '\n\n基线同步：' + version + '；本地总基线、工作区索引、研发交接和派生HTML已同步，在线副本未同步。\n');
for (const filename of fs.readdirSync(path.join(__dirname, 'issues')).filter(name => /^0[1-4]-/.test(name))) {
  const file = path.join(__dirname, 'issues', filename);
  fs.appendFileSync(file, '\n\n## 发布记录\n\n' + note + '\n');
}
console.log(version, release.release_id, release.commit_id);
