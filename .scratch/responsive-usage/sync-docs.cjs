const fs=require('node:fs');
const path=require('node:path');
const dir=__dirname;
const release=JSON.parse(fs.readFileSync(path.join(dir,'release.json'),'utf8')).data;
const production=JSON.parse(fs.readFileSync(path.join(dir,'production.json'),'utf8'));
if(release.status!=='finished'||release.error_logs.length||!production.versionMatches||!production.nav.labelsVisible||!production.entry.created||!production.myWork.hasBasicReturn||production.rows.some(row=>row.scrollWidth>row.width+1))throw Error('Release or production readback is incomplete');
const workspace='D:/workbuddy数据/艾服务开发';
const title='页面使用端与双端响应式兼容';
const summary=`${title}已发布，release${release.release_id} finished @${release.commit_id}，error_logs=[]。手机优先入口、手机PC共用办理页与PC优先后台已逐类登记。1024以下后台文字抽屉导航及全宽内容、桌面侧栏、共享弹窗视口/44px关闭区、关联/施工派单/调试转派/协助、人员长名、任务筛选/详情/附件和安全区完成响应式增量。31组隔离宽度状态、实际组件选择填写保存、61项服务回归、双端类型/lint/Stylelint/来源/Nest205/Vite通过。生产项目/工单管理/权限三页12组宽度、文字菜单、手机客户端首页及本人列表只读检查和版本资源一致。未做生产业务写入或发卡；真机相册/定位/软键盘、多账号完整接力及全部后台单条表单仍未逐项验收，客户报修独立站点本轮仅源码核查。已有手机六票完整设计保持原状态，未据本次增量标记全部完成。在线基线副本未同步。`;
function insertAfterHeading(file,entry){
 const old=fs.readFileSync(file,'utf8');
 if(old.includes(entry))return;
 const end=old.indexOf('\n');
 fs.writeFileSync(file,old.slice(0,end+1)+'\n'+entry+'\n'+old.slice(end+1));
}
const baseline=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let text=fs.readFileSync(baseline,'utf8');
if(!text.includes('### '+title)){
 const versions=[...text.matchAll(/> v3\.(\d+) 修订/g)].map(m=>Number(m[1]));
 const version='v3.'+(Math.max(...versions)+1);
 const end=text.indexOf('\n');
 text=text.slice(0,end+1)+`\n> ${version} 修订（2026-12-16，双端页面分类与兼容）：${summary}\n`+text.slice(end+1);
 const start=text.indexOf('## 11. 维护记录'),header=text.indexOf('\n|',start),separator=text.indexOf('\n|',header+2),insert=text.indexOf('\n',separator+2);
 if(start<0||header<0||separator<0||insert<0)throw Error('Baseline maintenance table missing');
 text=text.slice(0,insert+1)+`| 2026-12-16 | ${version} | 用户要求页面及交互兼容手机PC | 页面分类及10个前端文件响应式增量，release${release.release_id} @${release.commit_id.slice(0,7)} | 已上线 | 隔离DOM/服务/工程及生产只读通过，真机和后台全部表单未全验；在线副本未同步 |\n`+text.slice(insert+1);
 text+=`\n\n### ${title}（2026-12-16）\n\n${summary}\n\n正式规格、分工及证据为\`C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/\`。共享清单为\`.workbuddy/tasks/页面使用端与双端交互兼容清单-2026-12-16.md\`。此处明确URL的m前缀不决定使用端，关联/审核/评价均按双端交付；PC优先后台在手机具备基础操作，权限仍按实际服务器身份校验。\n`;
 fs.writeFileSync(baseline,text);
}
const shared=workspace+'/.workbuddy/tasks/页面使用端与双端交互兼容清单-2026-12-16.md';
insertAfterHeading(shared,`> 已发布并生产只读回验，release${release.release_id} finished @${release.commit_id.slice(0,7)}。本轮修复与验收范围见第六节，真实手机与全部后台表单尚未全验。`);
fs.writeFileSync(shared,fs.readFileSync(shared,'utf8').replace('类型、工程、其他场景和发布状态将补入该目录verification.md及release.json，正式上线以finished及生产页面回验为准。','双端类型、工程及相关61项服务回归已通过。本轮release为finished，生产回查结果见该目录verification.md、release.json及production.json。'));
fs.appendFileSync(shared,`\n\n### 本轮最终发布与验收结果\n\n${summary}\n\n正式证据目录为\`C:/Users/AZP-G0568/.codex/worktrees/ais-responsive-usage/aiservice-src/.scratch/responsive-usage/\`，release.json及production.json分别记录平台发布和生产只读证据。\n`);
insertAfterHeading(workspace+'/AGENTS.md',`**${title}（2026-12-16）**：${summary} 清单\`.workbuddy/tasks/页面使用端与双端交互兼容清单-2026-12-16.md\`，正式证据树\`ais-responsive-usage/.scratch/responsive-usage\`。`);
insertAfterHeading(path.resolve('docs/交付工单研发交接.md'),'> '+summary+' 证据见.scratch/responsive-usage。');
const htmlFile='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=fs.readFileSync(htmlFile,'utf8');
if(!html.includes('id="responsive-usage-20261216"')){
 const section=`<section id="responsive-usage-20261216"><h2>页面使用端及手机PC兼容（2026-12-16）</h2><p>${summary}</p><p>手机客户端首页为/delivery/m/start，创建为/delivery/m/create，本人任务为/delivery/m。/delivery/m/home保留建单管理。任务、关联、派单、审核及客户评价均支持双端；后台按PC优先与手机基础操作验收。</p></section>`;
 const body=/<body[^>]*>/i.exec(html),at=body?body.index+body[0].length:html.length;
 fs.writeFileSync(htmlFile,html.slice(0,at)+section+html.slice(at));
}
for(const name of ['spec.md','verification.md']){
 const file=path.join(dir,name);
 fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('Status: in-progress','Status: done'));
}
fs.appendFileSync(path.join(dir,'verification.md'),`\n\n${summary}\n`);
console.log({release:release.release_id,shared,onlineSynced:false});
