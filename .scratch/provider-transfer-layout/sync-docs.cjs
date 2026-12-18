const fs = require('node:fs');
const root = 'D:/workbuddy数据/艾服务开发';
const release = JSON.parse(fs.readFileSync(__dirname + '/release.json', 'utf8').replace(/^\uFEFF/, '')).data;
const proof = JSON.parse(fs.readFileSync(__dirname + '/production-readback.json', 'utf8'));
if (release.status !== 'finished' || release.error_logs.length || proof.commit !== release.commit_id)
  throw Error('Release or readback missing');
const note = `服务商转派填写样式及施工入口已上线，release${release.release_id} finished @${release.commit_id}，error_logs=[]。施工、调试内外及协助三个弹窗统一左对齐标题说明、全宽选择框、长名截断与候选换行、底部取消确认区和内容滚动；服务商字段与转派按钮底部对齐。适用施工的工单显示转派入口，服务端不允许时点开说明原因，保留首次确认/施工阶段/权限/版本门禁；无需施工隐藏。修复取消不关闭，无提交不推送。18组实际组件DOM及360/390/1440三宽度、18项既有服务回归、双端类型/全仓Oxlint和Stylelint/来源/Nest219/Vite6462通过。生产截图对应工单详情和版本资源GET回读通过，未代做生产转派或发通知；真机与多账号收卡未实测。在线基线副本未同步。`;
const marker = '服务商转派填写样式与施工入口（2026-12-17）';
const baseline = root + '/.workbuddy/tasks/艾服务-需求流程基线.md';
let text = fs.readFileSync(baseline, 'utf8');
if (text.includes('### ' + marker)) throw Error('Already synchronized');
const versions = [...text.matchAll(/v3\.(\d+)/g)].map(m => Number(m[1]));
const version = 'v3.' + (Math.max(...versions) + 1);
text = text.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
text = text.replace('# 艾服务系统总基线', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-17，服务商转派填写样式与施工入口）：' + note);
text += '\n\n### ' + marker + '\n\n' + note + '\n\n| 2026-12-17 | ' + version + ' | 转派填写样式及施工入口 | 用户两张截图；三个弹窗及按钮 | release' + release.release_id + ' finished @' + release.commit_id + ' | 隔离DOM与工程及生产只读回验；真机及真实转派未测 |\n';
fs.writeFileSync(baseline, text);
fs.appendFileSync(root + '/AGENTS.md', '\n\n**' + marker + '**：' + note + ' 正式证据ais-provider-transfer-layout/aiservice-src/.scratch/provider-transfer-layout/。\n');
for (const file of ['docs/delivery/provider-assignment.md', 'docs/交付工单研发交接.md', root + '/aiservice-src/docs/交付工单研发交接.md'])
  fs.appendFileSync(file, '\n\n## ' + marker + '\n\n' + note + '\n');
const html = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
text = fs.readFileSync(html, 'utf8');
const section = '<section id="provider-transfer-layout"><h2>服务商转派填写样式与施工入口</h2><p>' + note + '</p></section>';
text = text.includes('</main>') ? text.replace('</main>', section + '</main>') : text.replace('</html>', section + '</html>');
fs.writeFileSync(html, text);
fs.writeFileSync(__dirname + '/publication.md', '# ' + marker + '\n\n' + note + '\n\n本地基线' + version + '。\n\n发布前比较线上29f2765与4e0f70c，应用源码仅本次DeliveryProviderTransferFields.tsx增量；并行短信代码完整保留。\n');
fs.writeFileSync(root + '/.workbuddy/tasks/服务商转派填写样式与施工入口-2026-12-17.md', '# ' + marker + '\n\n' + note + '\n\n证据目录：C:/Users/AZP-G0568/.codex/worktrees/ais-provider-transfer-layout/aiservice-src/.scratch/provider-transfer-layout/。\n');
console.log(version, release.release_id);
