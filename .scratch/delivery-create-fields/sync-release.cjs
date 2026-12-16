const fs = require('node:fs');
const path = require('node:path');
const workspace = 'D:/workbuddy数据/艾服务开发';
const marker = '交付建单字段调整正式上线';
const note = 'release7719798725337746616 finished @cd2c4dd9b1aa4de46b1e9b34500dfab2b1fecae2，error_logs=[]。PC/H5创建移除项目名称，运营方/管理方显示必填；创建及普通资料编辑前后端校验同步，历史读取兼容。已保留详情共用组件、服务商转派、负责人地址排序、协助搜索及时间空态修复。48项相关回归、双端类型、全局Oxlint及Nest185/Vite6396构建通过。真实线上PC新建弹窗、H5创建页及SC-058详情只读DOM确认新名称/必填/项目名创建隐藏且详情保留，PC资源commit与本次发布一致。生产建单/编辑保存、真实项目关联和多角色接力未实测。';
const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline = fs.readFileSync(baselinePath, 'utf8');
if (!baseline.includes(marker)) {
  const versions = [...baseline.matchAll(/v3\.(\d+)/g)].map(match => Number(match[1]));
  const version = 'v3.' + (Math.max(...versions) + 1);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  baseline = baseline.replace('> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。',
    '> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。\n> ' + version + ' 修订（2026-12-16，' + marker + '）：' + note);
  baseline = baseline.replace(/^\| `operatorInfo\/operatorPhone`.*$/m,
    '| `operatorInfo/operatorPhone` | operatorInfo显示名为运营方/管理方，创建与普通资料编辑必填，历史读取兼容；release7719798725337746616 @cd2c4dd已上线；operatorPhone沿用既有UI移除决定 | `shared/delivery-source/delivery-fields.ts` |');
  baseline += '\n| 2026-12-16 | ' + version + ' | 用户要求立即发布建单字段修改 | ' + marker + '。' + note +
    ' | release7719798725337746616 finished @cd2c4dd，error_logs=[] | 发布、production-pc.json及production-h5-detail.json见ais-create-fields-spec/.scratch/delivery-create-fields；在线基线副本尚未同步 |\n';
  fs.writeFileSync(baselinePath, baseline);
  console.log(JSON.stringify({ baselineVersion: version }));
}
const indexPath = path.join(workspace, 'AGENTS.md');
let index = fs.readFileSync(indexPath, 'utf8');
index = index.replace(/^\*\*交付建单项目名称移除与运营方\/管理方必填（2026-12-16）\*\*.*$/m,
  '**交付建单项目名称移除与运营方/管理方必填（2026-12-16）**。' + note +
  ' 正式规格、三票、逐页影响与生产证据在`C:/Users/AZP-G0568/.codex/worktrees/ais-create-fields-spec/aiservice-src/.scratch/delivery-create-fields/`，共享索引为`.workbuddy/tasks/交付建单字段调整-规格与任务索引-2026-12-16.md`。');
fs.writeFileSync(indexPath, index);
const sharedPath = path.join(workspace, '.workbuddy/tasks/交付建单字段调整-规格与任务索引-2026-12-16.md');
let shared = fs.readFileSync(sharedPath, 'utf8');
if (!shared.includes(marker)) {
  shared = shared.replace('Status: ready-for-agent', 'Status: ready-for-agent\n\n**' + marker + '（2026-12-16）**。' + note);
  shared = shared.replace('生产验证仍未完成。没有提交或发布。', '已于本轮正式发布，生产页面只读验证通过。历史“本地未发布”阶段已由顶部正式上线记录覆盖。');
  fs.writeFileSync(sharedPath, shared);
}
const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html = fs.readFileSync(htmlPath, 'utf8');
html = html.replace(/<section id="delivery-create-fields-20261216">[\s\S]*?<\/section>/,
  '<section id="delivery-create-fields-20261216"><h2>' + marker + '</h2><p>' + note +
  '</p><p>项目名称由创建后关联结果展示。运营方/管理方沿用operatorInfo，历史空值可读取，普通资料编辑需补齐。</p></section>');
fs.writeFileSync(htmlPath, html);
console.log(JSON.stringify({ sharedIndex: true, derivedHtml: true, onlineCopy: 'not-synced' }));
