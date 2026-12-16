const fs = require('node:fs');
const path = require('node:path');

const workspace = 'D:/workbuddy数据/艾服务开发';
const feature = 'C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src/.scratch/site-contact-operator';
const marker = '现场联系人与运营方调试填写正式上线';
const note = 'PC/H5创建、编辑、详情、服务商查看、项目关联及手机资料统一显示现场联系人、现场联系人联系方式，沿用原联系人和电话历史值。创建不再收集运营方/管理方，普通编辑只读并保留当前值；当前实际调试人员可在适用调试准备和执行阶段填写，协助、施工、未派人员及终态不能写入。专用保存带revision冲突保护、2000字限制和日志，审批等待期间可准备，不新增完成调试必填闸门。release7719856740485991692 finished @3b0e6291060c99ec43366a7b624e04b60ec694d8，error_logs=[]。13项专项、69项关联服务、35项真实组件浏览器检查及双端类型/lint/Nest/Vite通过。生产PC/H5创建、PC详情、服务商查看、项目关联、H5完整资料和SC-064调试填写入口七组只读验收通过，未保存生产业务资料，真实多账号接力未实测，在线基线登录阻塞。';
const onlineNote = '在线基线跳转WorkBuddy登录，未同步。';

const baselinePath = path.join(workspace, '.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline = fs.readFileSync(baselinePath, 'utf8');
let version = null;
if (!baseline.includes(marker)) {
  const versions = [...baseline.matchAll(/v3\.(\d+)/g)].map(match => Number(match[1]));
  version = 'v3.' + (Math.max(...versions) + 1);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  baseline = baseline.replace('# 艾服务系统总基线\n\n', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-16，' + marker + '）：' + note + '\n\n');
  baseline = baseline.replace(
    '### 4.4 调试、审核、转派与协助\n',
    '### 4.4 调试、审核、转派与协助\n\n#### 现场联系人与运营方填写职责（2026-12-16，已发布）\n\n'
      + '- 交付工单联系人在创建、编辑、详情、项目关联、服务商及手机入口统一显示现场联系人、现场联系人联系方式，沿用parkingContact/parkingContactPhone及历史值。项目关联页沿用它原有的联系人合并展示布局。\n'
      + '- PC/H5创建不收集运营方/管理方，服务端忽略创建传入值并落为空。普通编辑只读且不再因空运营方阻断其他资料保存，整单保存必须保留调试人员已填写的当前值。联系人原必填规则保留。\n'
      + '- 当前实际调试人员在本人任务通过专用接口保存运营方，支持待关联子系统、审批等待和适用执行阶段，带revision冲突保护、2000字限制及日志。协助、施工、未派人员、施工节点、终态和已提交回单禁止写入，PC轨迹和审核只读。不新增完成调试必填门槛，不改项目主档或通知规则。\n'
      + '- release7719856740485991692 finished @3b0e629，error_logs=[]。隔离保存、冲突、权限、重开及双端工程检查通过，生产七组只读回查通过；真实生产保存和多账号接力未实测。\n\n'
  );
  baseline = baseline.replace(
    /^\| `operatorInfo\/operatorPhone`.*$/m,
    '| `operatorInfo/operatorPhone` | operatorInfo显示名为运营方/管理方，创建不收集且落空，普通编辑只读并保留当前值；当前实际调试人员在适用调试任务填写，revision冲突保护、2000字限制及日志；release7719856740485991692 @3b0e629已上线；operatorPhone沿用既有UI移除决定 | `shared/delivery-source/delivery-fields.ts`；`debugging-execution.service.ts` |'
  );
  baseline = baseline.replace(
    /^\| `parkingContact\/parkingContactPhone`.*$/m,
    '| `parkingContact/parkingContactPhone` | 全入口显示现场联系人/现场联系人联系方式，建单必填并回写主表contactName/contactPhone，历史值保留；release7719856740485991692 @3b0e629已上线 | `shared/delivery-source/delivery-fields.ts`；`delivery-fields.service.ts` |'
  );
  baseline = baseline.replace('车场联系人、创建时间和合同要求留在工单详情', '现场联系人及联系方式、创建时间和合同要求留在工单完整详情');
  const maintenanceHeading = baseline.indexOf('## 11. 维护记录');
  if (maintenanceHeading < 0) throw Error('Missing maintenance section');
  const separator = baseline.indexOf('|---|---|---|---|---|---|\n', maintenanceHeading);
  if (separator < 0) throw Error('Missing maintenance table');
  const insertAt = separator + '|---|---|---|---|---|---|\n'.length;
  const row = '| 2026-12-16 | ' + version + ' | 用户要求创建字段改名并由调试服务商填写 | ' + marker + '。' + note
    + ' | 7719856740485991692 finished @3b0e6291060c99ec43366a7b624e04b60ec694d8，error_logs=[] | 规格、三票、隔离与生产证据见ais-site-contact-spec/.scratch/site-contact-operator；无生产业务写入，' + onlineNote + ' |\n';
  baseline = baseline.slice(0, insertAt) + row + baseline.slice(insertAt);
  fs.writeFileSync(baselinePath, baseline);
} else {
  version = baseline.match(/> 版本：(v3\.\d+)/)?.[1] ?? null;
}

const indexPath = path.join(workspace, 'AGENTS.md');
let index = fs.readFileSync(indexPath, 'utf8');
if (!index.includes(marker)) {
  index += '\n**' + marker + '（2026-12-16）**。' + note + ' 正式规格、三票、逐页影响与证据在`' + feature + '/`，仓库规则见`docs/delivery/site-contact-operator.md`，共享索引为`.workbuddy/tasks/现场联系人与运营方调试填写-规格与任务索引-2026-12-16.md`。\n';
  fs.writeFileSync(indexPath, index);
}

const sharedPath = path.join(workspace, '.workbuddy/tasks/现场联系人与运营方调试填写-规格与任务索引-2026-12-16.md');
if (!fs.existsSync(sharedPath)) {
  fs.writeFileSync(sharedPath, `# 现场联系人与运营方调试填写 · 规格与任务索引

Status: ready-for-agent

Execution: completed。${marker}，release7719856740485991692 finished @3b0e6291060c99ec43366a7b624e04b60ec694d8，error_logs=[]。

## 用户决定

1. 创建工单中的“车场联系人”“车场联系人联系方式”统一改为“现场联系人”“现场联系人联系方式”，其他使用同一交付字段的页面一并修改。
2. “运营方/管理方”不再由创建人填写，改由当前实际调试服务商在调试任务填写。沿用原存储键和历史值，不清空旧单。
3. 用户授权按to-spec、to-tickets整理未完成项并派单开发、测试验证和发布。

## 正式任务与实现

| 票 | 内容 | 结果 |
| --- | --- | --- |
| 01 | 现场联系人全入口统一 | PC/H5创建、编辑、详情、服务商、项目关联、协助派单详情、提示及新日志完成 |
| 02 | 运营方调试填写 | 创建免填、普通编辑只读并保留当前值、调试专用权限保存、冲突保护、全端回显完成 |
| 03 | 联合验收与发布 | 隔离真实组件/服务HTTP、双端工程、正式发布及生产七组只读验收完成 |

正式规格和证据目录：\`${feature}/\`。

## 当前规则

- 联系人继续使用parkingContact/parkingContactPhone，原必填和历史值保留。
- 运营方继续使用operatorInfo，创建服务端落空，普通资料编辑只读且不得用陈旧表单覆盖。
- 当前实际调试人员可在适用调试准备和执行阶段保存，支持待关联子系统和审批等待。协助、施工、未派人员、施工节点、终态及已提交回单禁止写入。
- 保存带revision冲突保护、2000字限制和日志。PC轨迹、审核及协助查看只读，不新增完成调试必填门槛。

## 验证与边界

13项专项、69项关联服务、35项实际React浏览器检查、任务动作/节点/地址回归、双端类型、全仓Oxlint、Nest195文件和Vite6434模块通过。

生产七组只读验收覆盖PC/H5创建、PC详情、服务商查看、项目关联、H5完整资料和SC-202612-064调试填写入口，页面资源commit与发布一致。SC-064原值11与GET一致，未修改时保存禁用。未创建工单、保存运营方、上传或发卡，真实多账号接力及生产保存未实测。

发布：release7719856740485991692，commit 3b0e6291060c99ec43366a7b624e04b60ec694d8，error_logs=[]。

${onlineNote}
`);
}

const htmlPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html = fs.readFileSync(htmlPath, 'utf8');
if (!html.includes('id="site-contact-operator-20261216"')) {
  if (!html.includes('<main>')) throw Error('Missing main element');
  const section = '<section id="site-contact-operator-20261216"><h2>' + marker + '</h2><p>' + note + '</p><p>本节覆盖此前“运营方/管理方创建及普通编辑必填”的口径。项目名称仍由创建后关联结果展示，运营方显示名保留，运营方联系方式继续沿用已移除决定。项目关联页沿用它原有的联系人合并展示布局，原始来源索引保留历史文字。</p></section>';
  html = html.replace('<main>', '<main>' + section);
}
html = html.replace(
  '<section id="delivery-create-fields-20261216"><h2>交付建单字段调整正式上线</h2>',
  '<section id="delivery-create-fields-20261216"><h2>交付建单字段调整正式上线（运营方条款已被后续覆盖）</h2><p class="notice">本节运营方/管理方创建及普通编辑必填条款，已被2026-12-16“现场联系人与运营方调试填写正式上线”覆盖。项目名称移除及历史验证继续有效。</p>'
);
fs.writeFileSync(htmlPath, html);

const result = {
  at: new Date().toISOString(),
  baselineVersion: version,
  sharedIndex: fs.existsSync(sharedPath),
  workspaceIndex: fs.readFileSync(indexPath, 'utf8').includes(marker),
  derivedHtml: fs.readFileSync(htmlPath, 'utf8').includes('id="site-contact-operator-20261216"'),
  onlineCopy: 'not-synced-login-required',
};
fs.writeFileSync(path.join(__dirname, 'doc-sync.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
