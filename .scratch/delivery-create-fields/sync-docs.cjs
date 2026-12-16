const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const feature = 'C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields';
const marker = '交付建单项目名称移除与运营方/管理方必填';
const note = 'PC/H5创建移除项目名称整项，创建后关联的项目名称继续在详情展示。operatorInfo显示名统一为运营方/管理方，创建与普通资料编辑前后端必填，拒绝遗漏、空串及纯空白，历史读取兼容。同步PC详情及列表编辑、H5提交详情、项目关联、服务商确认、H5执行只读信息、字段目录和新日志。既有项目运营/使用方主档属于不同实体。本地实现和隔离DOM通过，46项相关回归、双端类型、Oxlint、Nest/Vite及来源检查通过；尚未提交发布，生产建单/编辑和真实关联接力未实测。';
const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline = fs.readFileSync(baselinePath, 'utf8');
if (!baseline.includes(marker)) {
  const versions = [...baseline.matchAll(/v3\.(\d+)/g)].map(match => Number(match[1]));
  const version = 'v3.' + (Math.max(...versions) + 1);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  baseline = baseline.replace('> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。',
    '> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。\n> ' + version + ' 修订（2026-12-16，' + marker + '）：' + note);
  baseline = baseline.replace(/^\| `operatorInfo\/operatorPhone`.*$/m,
    '| `operatorInfo/operatorPhone` | operatorInfo显示名为运营方/管理方，2026-12-16用户明确创建与普通资料编辑必填，历史空值仍可读取，本地已实现待发布；operatorPhone沿用既有UI移除决定 | `shared/delivery-source/delivery-fields.ts` |');
  baseline += '\n| 2026-12-16 | ' + version + ' | 用户两张截图与to-spec/to-tickets | ' + marker + '。' + note +
    ' | 本地6a757d8增量，未提交发布 | 规格三票、影响矩阵和验证见ais-create-fields-spec/.scratch/delivery-create-fields；在线副本未同步 |\n';
  fs.writeFileSync(baselinePath, baseline);
  console.log(JSON.stringify({ baselineVersion: version }));
}
const indexPath = path.join(workspace, 'AGENTS.md');
let index = fs.readFileSync(indexPath, 'utf8');
if (!index.includes('ais-create-fields-spec')) {
  index += '\n**' + marker + '（2026-12-16）**。' + note + ' 正式规格、三票、逐页影响和验收在`' + feature + '/`，共享索引在`.workbuddy/tasks/交付建单字段调整-规格与任务索引-2026-12-16.md`。\n';
  fs.writeFileSync(indexPath, index);
}
const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html = fs.readFileSync(htmlPath, 'utf8');
if (!html.includes('id="delivery-create-fields-20261216"')) {
  if (!html.includes('<main>')) throw Error('Missing main element');
  html = html.replace('<main>', '<main><section id="delivery-create-fields-20261216"><h2>' + marker + '</h2><p>' + note +
    '</p><p>新增必填只应用创建和普通资料编辑保存，历史任务读取与节点暂存沿既有规则。详细验收边界见共享任务索引。</p></section>');
  fs.writeFileSync(htmlPath, html);
}
console.log(JSON.stringify({ sharedIndex: index.includes(feature), derivedHtmlUpdated: true }));
