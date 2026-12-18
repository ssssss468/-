const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const folder = path.resolve('.scratch/release-readiness');
const release = JSON.parse(fs.readFileSync(path.join(folder,'release.json'),'utf8')).data;
const parity = JSON.parse(fs.readFileSync(path.join(folder,'results/production-parity.json'),'utf8'));
const client = JSON.parse(fs.readFileSync(path.join(folder,'results/production-client.json'),'utf8'));
const tests = JSON.parse(fs.readFileSync(path.join(folder,'results/final/test-results.json'),'utf8'));
assert.equal(release.status,'finished');
assert.equal(release.error_logs.length,0);
assert.equal(release.commit_id,client.commit);
assert.ok(parity.passed && client.passed && tests.total === tests.passed);
const summary = `上线前全模块一致性核查已发布，release${release.release_id} finished @${release.commit_id}，error_logs=[]。覆盖43路由、17功能域、72基础页面字段及30交付保存键，19票完成本批开发及核验。统一任务入口、验收草稿及部分上传、授权筛选和分页、SLA及销售、多入口共同详情、目录镜像与状态、授权锁和工单内正式子系统创建。保留最新要求显隐、手机精简、普通只读坐标取消及正式编号/软件系统模型。58测试文件、19专项脚本、9工程检查、59组共同详情、15组执行验收及26项新建弹窗通过，独立复审关闭。生产18接口200、客户未登录401、SC-063 revision${parity.revision}的24项同ID投影及实际PC/前端资源回读通过。本轮真实业务接力、真机、企业审批/外部生效及缺失接口仍按coverage.md登记。`;
const verificationPath = path.join(folder,'verification.md');
let verification = fs.readFileSync(verificationPath,'utf8');
if (!verification.includes('## 正式发布与新版本回读')) {
  verification += `\n## 正式发布与新版本回读\n\n${summary}\n\n正式候选及发布提交均为${release.commit_id}。发布前实时成功版本为7719897051974192307 @e29d7f7，已合入最新962b4aa及main并核对完整差异，见results/release-diff.txt。生产PC实际加载的资源URL包含相同提交，验收冲突、任务创建存储及合同名称标记均存在。普通详情合同名称、负责人和资料字段实际可见，普通坐标行不显示。\n\nresults/production-parity.json记录24项全部相等，读取前后revision均为${parity.revision}。results/production-client.json记录实际DOM和资源版本，results/production-readonly.json记录发布后18个200及客户401。未执行生产新建、通知、审批或现场提交来替代真实人员办理。旧错误暂停准入的镜像依正常目录同步按正式来源校正，原admitted/inactive读取兼容已生效。\n\n在线基线副本本轮未同步，本地总基线、共享入口、仓库文档和派生HTML已回填本次结果。独立开发树为C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src，桌面挂接工具返回Choose a registered linked Git worktree，继续以绝对路径交付。\n`;
  fs.writeFileSync(verificationPath,verification);
}
fs.writeFileSync(path.join(folder,'status.md'),`# 上线核查执行台账\n\nStatus: ready-for-agent\nExecution: released-and-verified-with-recorded-boundaries\n\n${summary}\n\n| 项目 | 结果 | 证据 |\n| --- | --- | --- |\n| 全模块盘点 | 43路由、17域、72基础字段、30交付保存键 | inventory / field-options / coverage |\n| 19票 | 本批实现、上游采用及联合验收完成 | issues / dispatch |\n| 全部测试 | 58文件全部通过 | results/final/test-results.json |\n| 专项及工程 | 19脚本与9工程检查通过 | results/supporting-final / results/final/quality.json |\n| 实际页面 | 59组详情、15组执行验收、39项授权筛选、30项操作分页、26项创建、选择器单/多选 | 各专项证据 |\n| 正式Base | 72字段及关联目标全部匹配，九次schema读取code0 | audits/catalog-base-schema-readonly.json |\n| 发布与实际回读 | finished且commit一致，24项共同投影相等，18接口200及客户401 | release.json / results/production-* |\n| 真实上线边界 | 外部接口、数量归属、国家字段、真机及真实业务接力仍有未闭环项 | coverage.md |\n\n完整结论和可复跑命令见verification.md与专项目录。ready-for-agent保留分诊含义，执行结果以Execution及证据为准。\n`);
for (const name of fs.readdirSync(path.join(folder,'issues'))) {
  const filename=path.join(folder,'issues',name);
  let text=fs.readFileSync(filename,'utf8');
  text=text.replace(/Execution: [^\r\n]+/,'Execution: released-verified').replaceAll('- [ ]','- [x]');
  fs.writeFileSync(filename,text);
}
const specPath=path.join(folder,'spec.md');
fs.writeFileSync(specPath,fs.readFileSync(specPath,'utf8').replace(/Execution: [^\r\n]+/,'Execution: released-verified'));

const workspace='D:/workbuddy数据/艾服务开发';
const baselinePath=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let baseline=fs.readFileSync(baselinePath,'utf8');
let version;
if (!baseline.includes('上线前全模块一致性核查已发布，release'+release.release_id)) {
  const versions=[...baseline.matchAll(/\bv3\.(\d+)\b/g)].map(match=>Number(match[1]));
  version='v3.'+(Math.max(...versions)+1);
  const lines=baseline.replace(/^> 版本：v3\.\d+/m,'> 版本：'+version).split('\n');
  lines.splice(1,0,'',`> ${version} 修订（2026-12-16，全模块上线核查）。${summary} 正式规格与19票位于ais-release-readiness/aiservice-src/.scratch/release-readiness，最终证据以verification.md、coverage.md及release.json为准。`,'');
  const table=lines.findIndex(line=>line.startsWith('| 日期 | 版本 | 会话 |'));
  assert.ok(table>=0);
  lines.splice(table+2,0,`| 2026-12-16 | ${version} | 用户要求全模块核查并派单开发测试 | 19票及43路由/17域一致性修复，正式schema、显隐、子系统创建复用、独立复审与完整回归 | ${release.release_id} finished @${release.commit_id.slice(0,7)} | 58测试/19专项/9工程及生产24项投影与资源通过，真实业务和外部缺口见coverage，在线未同步 |`);
  fs.writeFileSync(baselinePath,lines.join('\n'));
}
const entryPath=workspace+'/AGENTS.md';
let entry=fs.readFileSync(entryPath,'utf8');
entry=entry.replace(/\*\*上线前全模块一致性核查（2026-12-16，开发联验中）\*\*[^\r\n]*/,
  '**上线前全模块一致性核查正式上线（2026-12-16）**：'+summary+' 主树C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src，正式目录.scratch/release-readiness，共享索引.workbuddy/tasks/上线前全模块一致性-核查与开发索引-2026-12-16.md。其他会话保留本批与e29显隐增量，旧“开发中”记录作为历史。');
fs.writeFileSync(entryPath,entry);
const indexPath=workspace+'/.workbuddy/tasks/上线前全模块一致性-核查与开发索引-2026-12-16.md';
fs.writeFileSync(indexPath,`# 上线前全模块一致性核查与开发\n\n${summary}\n\n主集成树为C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src，正式目录.scratch/release-readiness。\n\n- spec.md与issues/记录19张正式票，dispatch.md记录分工与真正依赖。\n- inventory.md/json与field-options.md记录43路由、17域、字段及选项。\n- coverage.md记录全部模块结果、合理手机/角色差异、既有缺漏及真实验收边界。\n- verification.md、review.md、release.json及results/记录工程、实际组件、独立审查和生产读取。\n\n已合并e29d7f7/962b4aa的要求显隐、响应式、客户评价及正式子系统编号规则。普通详情按最新批准口径不显示坐标，地图及编辑内部坐标保留。普通关联项目名称为文本，PC及服务商沿原入口导航。原详情专项的额外共同模型仍在其独立树，本轮吸收已确认的字段和权限规则。\n\n真实设备、真实角色、正数预算现场链、企业审批至许可生效、客户验收及ERP附件、国家列与五级网格、ACMS数量归属、设备扫码/通道接口、手机号身份及短信仍按coverage明确边界。未据本批发布关闭这些既有专项。\n\n本地总基线、共享入口、仓库文档和页面字段派生HTML已更新，在线基线副本本轮未同步。\n`);
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=fs.readFileSync(htmlPath,'utf8');
const section=`<section id="release-readiness-20261216"><h2>上线前全模块一致性核查（2026-12-16）</h2><p>已发布${release.release_id}，提交${release.commit_id}。43条路由和17个功能域已核查，19票完成本批修复与核验。相同单据在PC、服务商、关联、本人及手机详情读取共同资料，补齐合同名称、销售、物料、正式子系统及资料链接，负责人紧随服务地址。普通坐标按最新规则不在详情显示。</p><p>卡片、类别列表和旧链接使用相同任务；验收远端更新保留草稿，冲突需核对后继续，部分上传失败保留成功附件。授权类型、撤回、日期、请求乱序和操作期间分页已统一。历史镜像在正式入口维护，旧状态兼容。工单内新建子系统与正式目录共用编号、软件系统联动及选填单项方案，新建后需明确保存关联。</p><p>保留按施工、调试和验收要求的字段显隐，手机摘要去重及空可选隐藏。58测试文件、19专项脚本、9工程检查和实际组件回归通过，生产同ID24项对照、18接口及实际前端版本回读通过。真机、多账号接力、企业审批和外部系统生效、国家级网格、ACMS数量归属、设备查询扫码通道等缺口继续按总基线和coverage登记。</p></section>`;
html=html.includes('id="release-readiness-20261216"')
  ? html.replace(/<section id="release-readiness-20261216">[\s\S]*?<\/section>/,section)
  : section+'\n'+html;
fs.writeFileSync(htmlPath,html);
console.log(JSON.stringify({release:release.release_id,commit:release.commit_id,version,tests:tests.total,productionParity:parity.checks.length}));
