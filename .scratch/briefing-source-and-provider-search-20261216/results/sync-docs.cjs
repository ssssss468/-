const fs=require('node:fs'),path=require('node:path');
const dir=__dirname,root='D:/workbuddy数据/艾服务开发';
const proof=JSON.parse(fs.readFileSync(dir+'/production.json','utf8')),r=proof.release;
if(r.status!=='finished'||!proof.commitMatched)throw Error('尚未完成发布核验');
const info=`release${r.release_id} finished @${r.commit_id.slice(0,7)}，error_logs=[]`;
const rule='施工与调试交底资料按用途分别返回和校验。施工沿用4个已确认PDF，调试文件真实链接尚未补齐，当前调试选项为空，明确选调试人员时仍需有效调试资料才可提交。施工服务商、施工人员、调试服务商、调试人员支持下拉及名称模糊搜索，人员按已选服务商限制，保存时校验准入、启用状态与正式身份归属。同人兼任同时校验两角色服务商。';
const baseline=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';let b=fs.readFileSync(baseline,'utf8');
const marker='交底资料分源与四字段搜索发布';
let version;
if(!b.includes(marker)){
 version='v3.'+(Math.max(...Array.from(b.matchAll(/v3\.(\d+)/g),m=>+m[1]))+1);
 const oldRows=b.split('\n').filter(l=>l.startsWith('| 2026-'));
 b=b.replace(/^> 版本：v3\.\d+/m,'> 版本：'+version);
 b=b.replace(/(^> 版本：[^\n]*\n)/m,'$1> '+version+' 修订（2026-12-16，'+marker+'）：'+rule+' '+info+'。双端类型、Oxlint、Nest/Vite、18项身份及17项派单路由回归通过。生产分源4/0、真实服务商关键词搜索、人员选项及页面资源回读通过。未提交生产工单或发卡，实际DOM完整办理未验收。\n');
 b=b.replace(/(### 4\.3 服务商与施工[^\n]*\n)/,'$1\n- 2026-12-16 '+rule+' '+info+'，覆盖此前两字段共用四文件口径。\n');
 b=b.replace('后续每次更新须补：','| 2026-12-16 | '+version+' | 用户截图要求分源和名称搜索，并明确发布 | '+rule+' | '+info+' | 工程及相关回归、生产API/资源只读回读通过，调试真实文件未补齐，完整DOM办理与生产提交未测，在线副本未同步 |\n\n后续每次更新须补：');
 for(const row of oldRows)if(!b.includes(row))throw Error('历史行缺失');fs.writeFileSync(baseline,b);
}
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';let html=fs.readFileSync(htmlPath,'utf8');if(!html.includes('id="briefing-source-search"')){const section='<section id="briefing-source-search"><h2>施工调试交底资料及服务商搜索</h2><p>'+rule+'</p><p>'+info+'。生产API和资源只读回读通过，调试文件链接待补齐，完整办理未验收。</p></section>';if(!html.includes('<main>'))throw Error('HTML main缺失');fs.writeFileSync(htmlPath,html.replace('<main>','<main>'+section));}
const note='\n\n## 2026-12-16 '+marker+'\n\n'+rule+' '+info+'。生产回读证据在 `.scratch/briefing-source-and-provider-search-20261216/results/production.json`。实际DOM完整办理与生产提交未测。\n';
for(const file of ['docs/delivery/provider-assignment.md','docs/交付工单研发交接.md']){const target=path.resolve(file);if(!fs.readFileSync(target,'utf8').includes(marker))fs.appendFileSync(target,note);}
const idx=root+'/AGENTS.md';let a=fs.readFileSync(idx,'utf8');if(!a.includes('**'+marker+'**'))fs.appendFileSync(idx,'\n**'+marker+'**（2026-12-16）：'+info+'。'+rule+' 生产只读回读通过，未提交工单或发卡。独立树ais-briefing-source-search同名scratch目录含证据，在线副本未同步。\n');
fs.appendFileSync(root+'/.workbuddy/memory/2026-12-16.md',note);
fs.writeFileSync(root+'/.scratch/briefing-source-and-provider-search-20261216/status.md','# 发布状态\n\n'+info+'。\n\n'+rule+'\n\n工程回归及生产API/资源回读通过。完整DOM办理与生产提交未测。\n');
fs.writeFileSync(dir+'/doc-sync.json',JSON.stringify({baseline:true,externalHtml:true,index:true,repositoryDocs:true,onlineSynced:false,version,release:r.release_id},null,2));
console.log(info);
