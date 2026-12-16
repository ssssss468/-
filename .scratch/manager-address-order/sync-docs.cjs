const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const baselinePath = 'D:/workbuddy数据/艾服务开发/.workbuddy/tasks/艾服务-需求流程基线.md';
const externalPath = 'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
const baseline = fs.readFileSync(baselinePath, 'utf8');
const version = /^> 版本：v3\.(\d+)，/m.exec(baseline);
if (!version) throw new Error('基线版本头无法识别');
const nextVersion = 'v3.' + (Number(version[1]) + 1);
const topic = '服务地址下方展示项目负责人';
const rule = '交付工单项目负责人紧随服务地址纵向展示，体现按服务地址匹配网格负责人的关系。同步 PC 新建、详情与编辑、H5 新建和提交后详情、H5 完整与折叠详情、项目关联整单信息及服务商确认整单信息。';
const evidence = '本地待发布，137feba 独立工作树；11种真实JSX/静态页面展示在1200与390像素的22项DOM位置验证通过，匹配中、未匹配、失败和已有负责人回显通过，双端类型检查及变更文件Oxlint通过。';
if (baseline.includes('#### 4.3.1.6 ' + topic)) throw new Error('基线已有本任务，须先核对');
const tableRows = baseline.split('\n').filter(line => line.startsWith('| 2026-')).length;
const marker = '#### 4.3.2 施工清单与影像';
const index = baseline.indexOf(marker);
const tail = baseline.indexOf('后续每次更新须补：');
if (index < 0 || tail < 0) throw new Error('基线插入位置缺失');
let updated = baseline.slice(0, tail) +
  `| 2026-12-16 | ${nextVersion} | 用户截图要求负责人放地址下方并核对全部页面 | §4.3.1.6，${rule} | 本地137feba候选，尚未发布 | ${evidence}；生产及在线副本待核验 |\n\n` +
  baseline.slice(tail);
updated = updated.replace(marker, `#### 4.3.1.6 ${topic}（2026-12-16，本地待发布）\n\n- ${rule}\n- ${evidence} 原地址识别、网格匹配、必填与提交使用既有逻辑。\n- 规格与验证位于 C:/Users/AZP-G0568/.codex/worktrees/ais-manager-address-order/aiservice-src/.scratch/manager-address-order/。\n\n` + marker);
updated = updated.replace(version[0], '> 版本：' + nextVersion + '，');
if (updated.split('\n').filter(line => line.startsWith('| 2026-')).length !== tableRows + 1) throw new Error('维护记录行数异常');
if (fs.readFileSync(baselinePath, 'utf8') !== baseline) throw new Error('基线被并发更新，请重试');
fs.writeFileSync(baselinePath, updated);

const external = fs.readFileSync(externalPath, 'utf8');
if (!external.includes('<main>')) throw new Error('外部说明缺少main');
if (external.includes('id="manager-address-order"')) throw new Error('外部说明已存在本任务');
const section = `<section id="manager-address-order"><h2>2026-12-16 ${topic}（本地待发布）</h2><p>${rule}</p><p>服务地址及识别反馈下方显示自动匹配的项目负责人，再展示经纬度、联系人等信息。负责人匹配中、匹配失败和已有值沿用各页面原反馈。H5任务折叠详情中也显示地址及负责人。</p><p>${evidence} 生产发布及在线副本同步待完成。</p></section>`;
if (fs.readFileSync(externalPath, 'utf8') !== external) throw new Error('外部说明被并发更新，请重试');
fs.writeFileSync(externalPath, external.replace('<main>', '<main>' + section));
console.log({ baselineVersion: nextVersion, rowCount: tableRows + 1, externalUpdated: true });
