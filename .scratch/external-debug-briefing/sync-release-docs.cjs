const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8').replace(/^\uFEFF/, '')).data;
const qa = JSON.parse(fs.readFileSync(__dirname + '/results/02-dom-http.json', 'utf8'));
if (release.status !== 'finished' || release.error_logs?.length || qa.counts.failed || qa.counts.passed < 29) {
  throw Error('Release or final QA not verified');
}
const summary = `外部调试转派交底资料已上线：release${release.release_id} finished @${release.commit_id}，error_logs=[]。群成员可共同选择准入外部人员和正式调试交底，服务端按目录解析可信名称/URL，事务更新人员、资料、版本、日志、完成快照和个人通知outbox。PC/H5读取同一资料，历史完成快照不被后续改动覆盖。读取失败提供重试并保留选择，成功提交后的回读失败不重复提交。32项服务、18项身份、${qa.counts.passed}项实际React/HTTP/通知/新人员资料场景及工程检查通过；生产版本资源只读回验通过。未执行生产工单转派或群发，真实群收卡、不同账号登录和文件平台权限未实测。`;
const baseline = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let text = fs.readFileSync(baseline, 'utf8');
const match = text.match(/> 版本：v3\.(\d+)/);
if (!match) throw Error('Missing baseline version');
const version = 'v3.' + (Number(match[1]) + 1);
text = text.replace(match[0], '> 版本：' + version);
text = text.replace('# 艾服务系统总基线', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-16，外部调试转派交底资料发布）：' + summary);
text += '\n\n### 外部调试转派交底正式发布（2026-12-16）\n\n' + summary + '\n\n| 2026-12-16 | ' + version + ' | 用户要求完成派单开发测试，本轮复审补03读取恢复并交付 | 外部人员与调试资料共同回填、失败恢复及通知链路 | release' + release.release_id + ' finished @' + release.commit_id + ' | 隔离与生产资源回读分别记录；真实生产接力未实测，在线副本未同步 |\n';
fs.writeFileSync(baseline, text);
fs.appendFileSync(path.join(workspace, 'AGENTS.md'), '\n\n**外部调试转派交底资料正式发布（2026-12-16）**：' + summary + ' 规格、三票与结果位于`C:/Users/AZP-G0568/.codex/worktrees/ais-external-debug-briefing/aiservice-src/.scratch/external-debug-briefing/`。此前未发布为历史阶段。\n');
for (const file of [path.resolve('docs/交付工单研发交接.md'), path.join(workspace, 'aiservice-src/docs/交付工单研发交接.md')]) {
  fs.appendFileSync(file, '\n\n## 外部调试转派交底资料正式发布（2026-12-16）\n\n' + summary + '\n');
}
const html = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
text = fs.readFileSync(html, 'utf8');
text = text.replace('外部调试转派交底资料（本地完成，未发布）', '外部调试转派交底资料（已上线）');
text = text.replace('</html>', '<section id="external-debug-briefing-live"><h2>外部调试转派交底资料正式发布</h2><p>' + summary + '</p></section></html>');
fs.writeFileSync(html, text);
fs.appendFileSync(path.join(workspace, '.workbuddy/tasks/外部调试转派交底资料-规格与任务索引-2026-12-16.md'), '\n\n## 正式发布\n\n' + summary + '\n\n本地总基线同步至' + version + '，在线副本未同步。\n');
fs.writeFileSync(__dirname + '/publication.md', '# 正式发布\n\n' + summary + '\n\n本地基线' + version + '；在线副本未同步。\n');
fs.writeFileSync(__dirname + '/release-doc-sync.json', JSON.stringify({at: new Date().toISOString(), baseline: version, release: release.release_id, commit: release.commit_id, onlineBaselineSynced: false}, null, 2));
console.log(version, release.release_id, release.commit_id);
