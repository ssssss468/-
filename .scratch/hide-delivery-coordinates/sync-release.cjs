const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const marker = '创建页取消独立经纬度，详情继续展示';
const note = '用户明确只有创建工单不需要独立经纬度字段，坐标由地址自动带出；工单详情、查看工单及编辑继续展示经纬度，可采用地址旁紧凑形式。已移除PC创建独立字段，并补回并发地址统一发布收起的共用详情及手机详情坐标，服务地址原文统一保留。release7719810234634521802 finished @1ed2b99d5b5ab5dba3c715d6745c6152711f2649，error_logs=[]。本地DOM填写提交确认坐标载荷和负责人保留，既有真实地址服务/创建/保存及地址跨入口回归、类型/lint/Vite6423通过。生产PC新建、SC-058详情及服务商查看工单只读DOM通过，资源commit一致，未写生产业务数据。此决定覆盖v3.80及service-address-display中详情坐标行收起条款。';
const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline = fs.readFileSync(baselinePath, 'utf8');
if (!baseline.includes(marker)) {
  const versions = [...baseline.matchAll(/v3\.(\d+)/g)].map(match => Number(match[1]));
  const version = 'v3.' + (Math.max(...versions) + 1);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  baseline = baseline.replace('# 艾服务系统总基线', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-16，' + marker + '）：' + note);
  baseline += '\n| 2026-12-16 | ' + version + ' | 用户截图及明确仅创建移除独立字段、详情保留坐标 | ' + note +
    ' | release7719810234634521802 finished @1ed2b99 | 规格与实际页面证据见ais-hide-coordinates/.scratch/hide-delivery-coordinates；生产创建及编辑保存未实测，在线基线尚未同步 |\n';
  fs.writeFileSync(baselinePath, baseline);
  console.log(JSON.stringify({ version }));
}
const indexPath = path.join(workspace, 'AGENTS.md');
let index = fs.readFileSync(indexPath, 'utf8');
if (!index.includes(marker)) {
  index += '\n**' + marker + '（2026-12-16）**。' + note +
    ' 规格和证据在`C:/Users/AZP-G0568/.codex/worktrees/ais-hide-coordinates/aiservice-src/.scratch/hide-delivery-coordinates/`，共享范围说明见`.workbuddy/tasks/创建工单经纬度字段-修改范围-2026-12-16.md`。\n';
  fs.writeFileSync(indexPath, index);
}
const sharedPath = path.join(workspace, '.workbuddy/tasks/创建工单经纬度字段-修改范围-2026-12-16.md');
let shared = fs.readFileSync(sharedPath, 'utf8');
if (!shared.includes('7719810234634521802')) fs.writeFileSync(sharedPath, shared + '\n## 正式发布\n\n' + note + '\n');
const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html = fs.readFileSync(htmlPath, 'utf8');
if (!html.includes('id="create-coordinate-field-only"')) {
  if (!html.includes('<main>')) throw Error('main element missing');
  html = html.replace('<main>', '<main><section id="create-coordinate-field-only"><h2>' + marker + '</h2><p>' + note + '</p></section>');
  fs.writeFileSync(htmlPath, html);
}
console.log(JSON.stringify({ shared: true, externalHtml: true, onlineCopy: 'not-synced' }));
