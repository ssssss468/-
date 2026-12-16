const fs=require('node:fs'),assert=require('node:assert/strict');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
assert.equal(release.commit_id,'42fbf0bbfe4d685606ee00d265059d90452e0dc9');
const production=JSON.parse(fs.readFileSync(__dirname+'/production-after.json','utf8'));
assert(production.hasDraftSaves&&production.historyMarker&&production.continueMarker);
const root='D:/workbuddy数据/艾服务开发';
const description='施工资料暂存后可跨天重开继续填写，每次成功保存记录服务器时间和当次完整资料（附件引用），旧记录不被后续修改或正式提交覆盖。H5本人施工、PC施工摘要及审核页共用只读暂存历史。普通暂存可缺项，不推进、不发起完工审核；失败与409保留本地草稿，可显式读取最新记录核对。施工过程仍仅按清单填写，不恢复固定比例、说明或随工表输入；旧字段只读保留，新版本前不补造保存时间。';
const evidence='真实服务固定两天及失败/版本/权限/提交锁定回归通过；实际React+真实服务HTTP九项DOM覆盖上传暂存刷新、跨天、失败重试、PC/审核和409读回。双端类型/Oxlint/Stylelint/Nest/Vite及任务/清单/来源门禁通过。生产SC-063接口、新提交资源与真实页面只读回验，未代填生产资料；真实生产跨两个自然日续填未本轮实测。';
const baselinePath=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let baseline=fs.readFileSync(baselinePath,'utf8');
assert(!baseline.includes('施工跨天暂存及当次记录正式上线'));
const oldRows=baseline.split('\n').filter(line=>line.startsWith('| 2026-'));
const match=baseline.match(/> 版本：v(\d+)\.(\d+)/);assert(match);
const version='v'+match[1]+'.'+(Number(match[2])+1);
baseline=baseline.replace(match[0],'> 版本：'+version)
  .replace(/(> 版本：[^\n]+\n)/,'$1> '+version+' 修订（2026-12-16，施工跨天暂存及当次记录正式上线）：'+description+'release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]。'+evidence+'\n');
const anchor=baseline.match(/#### 4\.3\.2 施工清单与影像[^\n]*\n/);assert(anchor);
baseline=baseline.replace(anchor[0],anchor[0]+'\n- '+description+'release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'。证据在construction-cross-day-save；'+evidence+'\n');
baseline+='\n| 2026-12-16 | '+version+' | 用户确认施工跨天暂存、当次内容及PC/H5一致，开发完直接上线 | '+description+' | release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[] | '+evidence+' |\n';
for(const row of oldRows)assert(baseline.split('\n').includes(row),'历史台账丢失');
fs.writeFileSync(baselinePath,baseline);
const section='<section id="construction-cross-day-save-20261216" data-group="交付执行" data-endpoint="H5端"><h2>施工跨天暂存与当次保存记录（2026-12-16）</h2><p>'+description+'</p><p>release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]。'+evidence+'</p></section>';
for(const htmlPath of ['D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html','docs/delivery/产品说明.html']){
  let html=fs.readFileSync(htmlPath,'utf8');assert(html.includes('</main>'));
  assert(!html.includes('id="construction-cross-day-save-20261216"'));
  html=html.replace('</main>',section+'</main>');fs.writeFileSync(htmlPath,html);
}
fs.appendFileSync('docs/交付工单研发交接.md','\n### 施工跨天暂存与当次记录（2026-12-16）\n\n'+description+'\n\nrelease'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]。'+evidence+' 规格、服务回归、隔离DOM及生产证据位于`.scratch/construction-cross-day-save/`。\n');
const indexPath=root+'/.workbuddy/tasks/施工跨天暂存-页面影响核查-2026-12-16.md';
let index=fs.readFileSync(indexPath,'utf8');
index=index.replace('状态：影响核查完成；本需求尚未开发发布。','状态：已开发上线。release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]。');
index=index.replace('## 已确认口径','## 当前实现（覆盖下文早期影响核查）\n\n'+description+'\n\n'+evidence+'\n\n## 已确认口径（早期核查；固定输入项以v3.56及当前实现为准）');
fs.writeFileSync(indexPath,index);
const agentsPath=root+'/AGENTS.md';
let agents=fs.readFileSync(agentsPath,'utf8');
agents=agents.replace('用户要求施工记录跨天暂存与保存当次完成内容；已核草稿、进度历史及PC/H5/审核/旧入口联动，需求未开发，须衔接pc-execution-h5-alignment共享展示专项',
  '施工跨天暂存、逐次资料与时间及PC/H5/审核共享历史已上线，release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'；规格与验证见ais-construction-cross-day树.scratch/construction-cross-day-save，生产跨自然日续填尚未实测');
fs.writeFileSync(agentsPath,agents);
fs.appendFileSync(root+'/.workbuddy/memory/2026-12-16.md','\n- 施工跨天暂存及逐次记录上线：release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，原子保存草稿与时间/快照，PC/H5审核共享只读；不恢复已移除固定施工表输入。九项DOM及服务/构建通过，生产只读回读；总基线'+version+'和外部HTML同步，在线副本需登录未同步。\n');
let spec=fs.readFileSync(__dirname+'/spec.md','utf8').replace('Status: in-progress','Status: done');
spec+='\n## 发布结果\n\nrelease'+release.release_id+' finished @'+release.commit_id+'，error_logs=[]。'+evidence+'\n';
fs.writeFileSync(__dirname+'/spec.md',spec);
fs.appendFileSync(__dirname+'/verification.md','\n已上线：release'+release.release_id+' finished @'+release.commit_id+'，error_logs=[]。相对上一线上5bd7a30业务差异仅三个施工前端、施工服务与共享schema；其他为验证/文档增量。总基线'+version+'及外部HTML已更新。'+evidence+'\n');
fs.writeFileSync(__dirname+'/doc-sync.json',JSON.stringify({version,release:release.release_id,commit:release.commit_id,
  preservedRows:oldRows.length,baseline:true,externalHtml:true,repoDocs:true,onlineBaselineSynced:false},null,2));
console.log(JSON.stringify({version,preservedRows:oldRows.length}));
