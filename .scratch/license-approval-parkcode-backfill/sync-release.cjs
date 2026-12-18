const fs=require('node:fs'),assert=require('node:assert/strict');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
const production=JSON.parse(fs.readFileSync(__dirname+'/production-readback.json','utf8'));
assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
assert.equal(production.commit,release.commit_id);assert.equal(production.pcMobileSameSource,true);
assert.equal(production.applications,0);
const root='D:/workbuddy数据/艾服务开发';
const canonical='C:/Users/AZP-G0568/.codex/worktrees/ais-license-parkcode-backfill/aiservice-src/.scratch/license-approval-parkcode-backfill/';
const description='软件授权当前审批实例APPROVED后读取ParkCode，先按明确正式子系统及项目关联写入Base业务系统parkcode并回读，再登记授权申请当前值和结果，关联工单PC/H5读取同一正式来源。主项和延期项分开，空值、冲突、错行、旧实例和撤回有保护；批准后失败补偿及人工重试沿用原权限，扫描公平轮转，恢复确认已有值时同样清除目录缓存。';
const evidence='56项相关回归（含25项核心回填/协调）、35项实际React DOM、6项数据转换及6组兼容检查通过，双端类型/Oxlint/Nest/Vite通过。主体生产资源、授权页新列及064 H5只读DOM已核，最终版本资源及PC/H5结构同源回读通过。';
const boundary='生产本地授权申请和绑定实例仍为0，本轮未创建审批、未写正式编码，真实批准到生产Base写入A20保持未验收。SQL锁保护本应用作业，不能视为对Base人工或其他应用并发的外部原子保护。';
const record='release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]。';
const baselinePath=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let baseline=fs.readFileSync(baselinePath,'utf8');
assert(!baseline.includes('软件授权ParkCode回填已开发上线与验收边界'));
const oldRows=baseline.split('\n').filter(line=>line.startsWith('| 2026-'));
const match=baseline.match(/> 版本：v(\d+)\.(\d+)/);assert(match);
const version='v'+match[1]+'.'+(Number(match[2])+1);
baseline=baseline.replace(match[0],'> 版本：'+version).replace(/(> 版本：[^\n]+\n)/,'$1> '+version+' 修订（2026-12-16，软件授权ParkCode回填上线）：'+record+description+evidence+boundary+'\n');
assert(baseline.includes('## 7. 基础档案、服务责任与售后'));
baseline=baseline.replace('## 7. 基础档案、服务责任与售后','#### 6.3.1 软件授权ParkCode回填已开发上线与验收边界\n\n'+record+description+'\n\n'+evidence+boundary+'\n\n原四票01—03开发与隔离验证完成，04页面覆盖与生产只读检查完成，A20待真实业务申请。规格、派单、独立审查及发布结果仍在 `'+canonical+'`。目录人工浏览继续只读，自动回填仅更新审批对应记录的业务编码，不把审批通过或取得编码视作真实许可生效。\n\n## 7. 基础档案、服务责任与售后');
baseline+='\n| 2026-12-16 | '+version+' | 用户明确派单完成审批ParkCode回填开发与测试 | '+description+' | '+record+' | '+evidence+boundary+' |\n';
for(const row of oldRows)assert(baseline.split('\n').includes(row));
fs.writeFileSync(baselinePath,baseline);
const indexName='软件授权审批ParkCode回填-规格与页面影响-2026-12-16.md';
const indexPath=root+'/.workbuddy/tasks/'+indexName;
fs.appendFileSync(indexPath,'\n## 开发与发布结果\n\n'+record+description+'\n\n'+evidence+boundary+'\n\n01—03开发完成，04的真实批准写入验收保留。最终隔离发布树为 C:/Users/AZP-G0568/.codex/worktrees/ais-license-parkcode-release/aiservice-src。当前结果以本节及verification.md为准，前文未开发描述为规格初建阶段。\n');
const agentsPath=root+'/AGENTS.md';let agents=fs.readFileSync(agentsPath,'utf8');
agents=agents.replace(/\| `软件授权审批ParkCode回填-规格与页面影响-2026-12-16\.md` \|[^\n]*/,
 '| `'+indexName+'` | 审批APPROVED取码，先正式子系统后工单已开发上线。'+record+'56相关回归/35DOM/6转换及生产只读通过，本地申请及实例0，真实批准写入A20未验收；独立开发树ais-license-parkcode-backfill、发布树ais-license-parkcode-release |');
fs.writeFileSync(agentsPath,agents);
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=fs.readFileSync(htmlPath,'utf8');assert(html.includes('</main>'));
html=html.replace('</main>','<section id="license-parkcode-backfill-release-20261216"><h2>软件授权ParkCode回填上线</h2><p>'+record+description+'</p><p>联动授权列表、详情、修改重提及授权办理，子系统管理、项目档案、PC工单信息与查看弹窗、H5详情和调试子系统。原名称数组保持兼容，当前正式码与来源码独立显示，重复的名称区已移除。</p><p>'+evidence+boundary+'</p></section></main>');fs.writeFileSync(htmlPath,html);
let verification=fs.readFileSync(__dirname+'/verification.md','utf8');
verification+='\n## 最终发布与生产检查\n\n'+record+evidence+'\n\n主体版本为release7719812902777146620 @1fb25ac，最终补齐已一致目标的缓存失效。最终基于最新生产主线，业务差异限定本功能。'+boundary+'\n\n生产读回见production-readback.json，主体生产DOM见production-ui.json。本地总基线'+version+'、根索引及外部流转HTML已更新，在线WorkBuddy副本仍未同步。最终相关回归为56项，含新增缓存恢复检查。\n';
fs.writeFileSync(__dirname+'/verification.md',verification);
let spec=fs.readFileSync(__dirname+'/spec.md','utf8');
spec=spec.replace('Status: ready-for-agent','Status: ready-for-agent\n\n执行状态为已开发上线。真实审批生产写入A20未验收，当前证据见verification.md。');
fs.writeFileSync(__dirname+'/spec.md',spec);
for(const name of ['01-approved-single-backfill.md','02-extension-multiple-targets.md','03-recovery-and-compensation.md']){
 const path=__dirname+'/issues/'+name;
 let ticket=fs.readFileSync(path,'utf8').replaceAll('- [ ]','- [x]');
 ticket+='\n## Comments\n\n开发与适用隔离验证完成。'+record+'真实批准到正式目标的生产写入统一保留在04/A20，不能据隔离通过称已完成该项。\n';fs.writeFileSync(path,ticket);
}
const fourth=__dirname+'/issues/04-all-pages-and-acceptance.md';
let last=fs.readFileSync(fourth,'utf8');
const lines=last.split('\n').map(line=>line.startsWith('- [ ]')&&!line.includes('真实应用身份')&&!line.includes('手机布局')?line.replace('- [ ]','- [x]'):line);
last=lines.join('\n')+'\n## Comments\n\n页面开发、35项实际组件DOM及生产只读通过。A20真实批准写入尚未通过，不能关闭整票。移动布局、错误恢复已测，生产跨账号权限拒绝与实际脏草稿并发未整体复验。'+record+'\n';
fs.writeFileSync(fourth,last);
fs.writeFileSync(__dirname+'/dispatch.md','# 四票执行状态\n\nStatus: ready-for-agent\n\n| 工单 | 执行状态 | 验证边界 |\n| --- | --- | --- |\n| 01 单目标自动回填 | 开发与隔离验证完成 | 真实批准写入依04/A20保留 |\n| 02 延期多目标 | 开发与隔离验证完成 | 明确关联及错行保护已覆盖 |\n| 03 恢复补偿 | 开发与隔离验证完成 | 批准状态不变化、人工重试、扫描公平及缓存恢复覆盖 |\n| 04 全页面及真实验收 | 页面已上线，整票未关闭 | 35DOM与生产只读通过，A20与跨账号并发仍未整体验收 |\n\n'+record+evidence+boundary+'\n');
fs.writeFileSync(__dirname+'/publication.json',JSON.stringify({at:new Date().toISOString(),version,tracker:'local-markdown',tickets:4,developmentStarted:true,appPublished:true,release:release.release_id,commit:release.commit_id,productionApprovedWriteTested:false,localBaselineUpdated:true,externalHtmlPlanUpdated:true,onlineBaselineSynced:false,preservedRows:oldRows.length},null,2));
fs.appendFileSync(root+'/.workbuddy/memory/2026-12-16.md','\n- 软件授权ParkCode回填已开发上线。'+record+evidence+boundary+'总基线'+version+'，原四票04/A20保持未完成。\n');
for(const name of ['verification.md','spec.md','dispatch.md','publication.json','release.json','production-readback.json','production-readback.cjs','production-ui.json','production-ui.mjs']){
 if(fs.existsSync(__dirname+'/'+name))fs.copyFileSync(__dirname+'/'+name,canonical+name);
}
for(const name of fs.readdirSync(__dirname+'/issues'))if(name.endsWith('.md'))fs.copyFileSync(__dirname+'/issues/'+name,canonical+'issues/'+name);
console.log(JSON.stringify({version,release:release.release_id,productionApprovedWriteTested:false,preservedRows:oldRows.length}));
