const fs=require('node:fs');
const path=require('node:path');
const dir=__dirname;
const release=JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8')).data;
if(release.status!=='finished'||release.error_logs.length)throw Error('Release not verified');
const workspace='D:/workbuddy数据/艾服务开发';
const marker='调试准备填写取消子系统前置';
const summary=`${marker}已上线，release${release.release_id} finished @${release.commit_id}，error_logs=[]。实际调试人在工单进入调试阶段后，未关联子系统、未首次签到或待审批时可填写通用核查、上传调试检查清单及填写培训资料并保存，刷新可续填；准备快照单列到访前记录，后续补关联保留草稿。PC/H5共用。正式任务完成、回单及定位签到仍按各自规则，施工阶段、已签退、只读及非本人保持原权限。57项相关服务、85项调试断言、18项身份、双端类型/Oxlint/Nest195/Vite6434和实际DOM填写上传保存刷新通过。生产资源commit一致，064仍施工revision10只读，057历史执行保留，002协助只读。生产业务写入、真实平台文件上传及完整现场接力未代填；在线副本未同步。`;
const evidence='C:/Users/AZP-G0568/.codex/worktrees/ais-debug-draft-without-subsystems/aiservice-src/.scratch/debug-draft-without-subsystems/';
function prependAfterHeading(file,entry){
  const old=fs.readFileSync(file,'utf8');
  if(old.includes(entry))return;
  const end=old.indexOf('\n');
  fs.writeFileSync(file,old.slice(0,end+1)+'\n'+entry+'\n'+old.slice(end+1));
}
const baseline=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let text=fs.readFileSync(baseline,'utf8');
if(!text.includes('### '+marker)){
  const matches=[...text.matchAll(/> v3\.(\d+) 修订/g)];
  const version='v3.'+(Math.max(...matches.map(m=>Number(m[1])))+1);
  const end=text.indexOf('\n');
  text=text.slice(0,end+1)+`\n> ${version} 修订（2026-12-16，调试准备资料提前填写）：${summary}\n`+text.slice(end+1);
  const maintenance=text.indexOf('## 11. 维护记录');
  const header=text.indexOf('\n|',maintenance);
  const separator=text.indexOf('\n|',header+2);
  const insertion=text.indexOf('\n',separator+2);
  if(maintenance<0||header<0||separator<0||insertion<0)throw Error('Maintenance table missing');
  text=text.slice(0,insertion+1)+`| 2026-12-16 | ${version} | 用户要求取消子系统关联填写前置 | ${marker}，发布${release.release_id} @${release.commit_id.slice(0,7)} | 已上线 | 服务/DOM/工程及生产只读通过，现场完整办理未测，在线副本未同步 |\n`+text.slice(insertion+1);
  text+=`\n\n### ${marker}（2026-12-16）\n\n${summary}\n\n本项定向覆盖先关联和首次签到后才准填写的准备资料限制，保留此前已确认的正式执行条件。早期网格关联及手机新设计规格保持其原开发状态。正式规格、两票、派单及证据位于\`${evidence}\`。\n`;
  fs.writeFileSync(baseline,text);
}
const indexFile=workspace+'/.workbuddy/tasks/调试准备填写-开发发布索引-2026-12-16.md';
fs.writeFileSync(indexFile,`# ${marker}\n\n${summary}\n\n正式目录为\`${evidence}\`。spec.md、issues、verification.md、tests-final.txt、release.json及production-after.json为跨会话证据入口。实际页面操作脚本位于ui，开发已由主会话自派完成。\n`);
prependAfterHeading(workspace+'/AGENTS.md',`**${marker}（2026-12-16）**：${summary} 正式证据目录\`${evidence}\`，共享索引\`.workbuddy/tasks/调试准备填写-开发发布索引-2026-12-16.md\`。`);
prependAfterHeading(path.resolve('docs/交付工单研发交接.md'),'> '+summary+' 证据见.scratch/debug-draft-without-subsystems。');
const htmlFile='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=fs.readFileSync(htmlFile,'utf8');
if(!html.includes('id="debug-preparation-20261216"')){
 const section=`<section id="debug-preparation-20261216"><h2>调试资料可提前填写（2026-12-16）</h2><p>${summary}</p></section>`;
 const body=/<body[^>]*>/i.exec(html);
 const index=body?body.index+body[0].length:html.length;
 html=html.slice(0,index)+section+html.slice(index);
 fs.writeFileSync(htmlFile,html);
}
for(const relative of ['spec.md','issues/01-draft.md','issues/02-verification.md']){
 const file=path.join(dir,relative);
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(/ready-for-agent|in-progress/g,'done'));
}
fs.appendFileSync(path.join(dir,'verification.md'),`\n\n${summary}\n\n发布前线上基线为7719878773827914931 @9e68fcc3，最终发布提交${release.commit_id}含该版本且应用源码差异仅本专项。正常推送曾遇远端并发ref更新，fetch合并后重试成功，无强推。\n`);
console.log({release:release.release_id,baseline,indexFile,onlineSynced:false});
