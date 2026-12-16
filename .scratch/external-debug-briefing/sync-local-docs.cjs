const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const current = path.resolve('.');
const baseline = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
const summary = '外部调试转派交底资料两票已完成本地开发与隔离验证。有效施工组群待办可共同选择外部调试人员与正式调试资料，服务端按调试目录解析可信名称/URL，与角色、版本、日志、完成快照和个人通知事务回填；PC/H5读取同一工单，旧人失权、新人读取与通知入口已在隔离真实服务/HTTP/页面验证。内部和协助规则保留。尚未提交/发布，未进行生产转派或群发；真实群收卡、不同实际账号登录与文件平台访问未实测，不宣称生产全链已验收。';
let text = fs.readFileSync(baseline, 'utf8');
const match = text.match(/> 版本：v3\.(\d+)/);
if (!match) throw Error('Cannot locate baseline version');
const version = 'v3.' + (Number(match[1]) + 1);
text = text.replace(match[0], '> 版本：' + version);
text = text.replace('# 艾服务系统总基线', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-16，外部调试转派交底资料）：' + summary);
text += '\n\n### 外部调试转派交底资料补齐（2026-12-16）\n\n' + summary + '\n\n规格、2票、影响及实际证据：`' + current.replaceAll('\\', '/') + '/.scratch/external-debug-briefing/`。原父票及生产未实测项保持开放，不重复派内部/协助/施工转派。调试资料使用已确认6份文件，不接受施工目录和伪URL；历史纯文本只读兼容，重新办理须选择有效项。完成结果使用本次快照，不因后续普通资料改变而篡改旧卡结果。\n\n| 2026-12-16 | ' + version + ' | 用户截图并要求to-spec/to-tickets、派单开发测试 | 外部转派人员+调试交底共同回填及页面通知联验两票 | 本地完成、未提交/发布 | 真实服务/HTTP/DOM及工程验证见专项results，生产实收/多账号/真实文件仍未实测；在线副本未同步 |\n';
fs.writeFileSync(baseline, text);
fs.appendFileSync(path.join(workspace, 'AGENTS.md'), '\n\n**外部调试转派交底资料本地完成（2026-12-16）**：' + summary + ' 最新入口`' + current.replaceAll('\\', '/') + '/.scratch/external-debug-briefing/`，索引见`.workbuddy/tasks/外部调试转派交底资料-规格与任务索引-2026-12-16.md`。\n');
for (const file of [path.join(current, 'docs/交付工单研发交接.md'), path.join(workspace, 'aiservice-src/docs/交付工单研发交接.md')]) {
  fs.appendFileSync(file, '\n\n## 外部调试转派交底资料（2026-12-16，本地完成）\n\n' + summary + '\n');
}
const html = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
text = fs.readFileSync(html, 'utf8').replace('</html>', '<section id="external-debug-briefing"><h2>外部调试转派交底资料（本地完成，未发布）</h2><p>' + summary + '</p></section></html>');
fs.writeFileSync(html, text);
fs.appendFileSync(path.join(workspace, '.workbuddy/tasks/外部调试转派交底资料-规格与任务索引-2026-12-16.md'), '\n\n## 当前开发验收状态\n\n' + summary + '\n\n总基线同步至' + version + '；在线副本未同步。\n');
fs.writeFileSync(path.join(__dirname, 'doc-sync.json'), JSON.stringify({at: new Date().toISOString(), baseline: version, scope: 'local-implemented-isolated-verified', published: false, onlineBaselineSynced: false}, null, 2));
console.log(version);
