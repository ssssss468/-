const fs = require('node:fs');
const root = 'D:/workbuddy数据/艾服务开发';
const baselinePath = root + '/.workbuddy/tasks/艾服务-需求流程基线.md';
const marker = '子系统创建与历史规范化需求确认';
const note = '用户已确认子系统管理增加创建按钮和弹窗，只新增正式档案、不自动申请授权，创建权限配置暂不扩展。不设子系统名称输入，系统生成固定格式编号SYS-YYYYMM-NNNNNN。所属项目、软件系统及联动软件类型必选，解决方案独立保留并单选，沿建议选填。设备调试资料模板按软件系统选择，不再由解决方案标签决定。同项目同软件允许多条。历史补独立编号及可确定分类，保留原档案ID、关联、原名称、方案与授权结果，异常分类单列，不删合并。历史多选方案与已提交快照保留，在办资料切换需列影响。grill-with-docs访谈已收束，正式规格见ais-subsystem-create-design/.scratch/subsystem-create-design/spec.md；尚未开发、迁移或发布。';
let baseline = fs.readFileSync(baselinePath, 'utf8');
if (!baseline.includes(marker)) {
  const version = 'v3.' + (Math.max(...[...baseline.matchAll(/v3\.(\d+)/g)].map(m => +m[1])) + 1);
  baseline = baseline.replace('# 艾服务系统总基线', '# 艾服务系统总基线\n\n> ' + version + ' 修订（2026-12-16，' + marker + '，未开发）：' + note);
  baseline = baseline.replace(/> 版本：v3\.\d+/, '> 版本：' + version);
  const heading = '### 4.4 调试、审核、转派与协助';
  if (!baseline.includes(heading)) throw Error('Baseline section missing');
  baseline = baseline.replace(heading, heading + '\n\n#### 子系统创建与分类最新确认（2026-12-16，待实现）\n\n' + note + '\n\n本项定向覆盖此前目录绝对只读和解决方案标签驱动设备调试模板的需求约定，实际生产仍保持原实现直到发布。原历史名称按项目名覆盖及解决方案删除建议已撤销。与建单网格关联专项共用正式创建模型，该专项本人网格权限和流程仍独立维护。\n');
  const section = baseline.indexOf('## 11. 维护记录');
  const divider = '|---|---|---|---|---|---|';
  const at = baseline.indexOf(divider, section);
  if (section < 0 || at < 0) throw Error('Baseline maintenance table missing');
  const insert = at + divider.length;
  baseline = baseline.slice(0, insert) + '\n| 2026-12-16 | ' + version + ' | 用户grill-with-docs逐项确认 | ' + note + ' | 需求确认，未发布 | 正式只读聚合审计20,413条；无正式写入，在线副本未同步 |' + baseline.slice(insert);
  fs.writeFileSync(baselinePath, baseline);
  console.log({baselineVersion:version});
}
const indexPath = root + '/AGENTS.md';
let index = fs.readFileSync(indexPath, 'utf8');
if (!index.includes('**' + marker)) {
  index += '\n**' + marker + '（2026-12-16，未开发）**。' + note + ' 共享索引为`.workbuddy/tasks/子系统创建与历史规范化-需求确认-2026-12-16.md`，文档工作树为`C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src`。\n';
  fs.writeFileSync(indexPath, index);
}
