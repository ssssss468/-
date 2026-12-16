const fs=require('node:fs'),path=require('node:path');
const directory=__dirname,workspace='D:/workbuddy数据/艾服务开发';
const baseline=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let text=fs.readFileSync(baseline,'utf8');
let state=fs.existsSync(directory+'/doc-sync.json')?JSON.parse(fs.readFileSync(directory+'/doc-sync.json','utf8')):null;
if(!state){
  const version=text.match(/> 版本：v(\d+)\.(\d+)/);
  if(!version)throw Error('基线版本不存在');
  state={version:`v${version[1]}.${Number(version[2])+1}`};
  text=text.replace(version[0],'> 版本：'+state.version);
  fs.writeFileSync(directory+'/doc-sync.json',JSON.stringify(state,null,2));
}
const receipt=fs.existsSync(directory+'/release.json')?JSON.parse(fs.readFileSync(directory+'/release.json','utf8')).data:null;
const released=receipt?.status==='finished'?`release${receipt.release_id} finished @${receipt.commit_id.slice(0,7)}，error_logs=[]`:'本地实现和隔离验收通过，生产待发布';
const summary='施工过程影像下只按本单施工清单的有效拍照条目展示填写入口，移除固定隐蔽工程随工记录表、完成比例和当日进度说明，并取消随工必填及缺项跳转。';
const detail='清单正数拍照项目继续逐项上传，免拍/零值/空项沿既定规则略过。有效清单无过程项显示空态，清单失败仍可暂存但禁止提交。施工前、完工、预约签到、审核及权限规则保持。历史随工和进度存储及独立只读快照保留，不清空旧资料。';
const evidence='真实施工服务验证空随工记录提交、清单缺图拒绝、读取失败及旧数据保留，真实React+真实服务HTTP验证上传暂存刷新、空态、错误及只读通过。生产完整提交和审核接力未本轮实测。';
const note='> '+state.version+' 修订（2026-12-16，施工过程仅按清单填写）：'+summary+released+'。'+evidence;
const notePattern=new RegExp('^> '+state.version.replace('.','\\.')+' 修订（2026-12-16，施工过程仅按清单填写）：.*$','m');
text=notePattern.test(text)?text.replace(notePattern,note):text.replace(/(> 版本：[^\n]+\n)/,'$1'+note+'\n');
const marker='#### 施工过程仅按清单填写（2026-12-16）';
const section=marker+'\n\n- '+summary+'\n- '+detail+'\n- '+released+'。'+evidence+'规格、两票及证据在C:/Users/AZP-G0568/.codex/worktrees/ais-process-checklist/aiservice-src/.scratch/process-checklist-only/。\n\n';
if(text.includes(marker)){
  const begin=text.indexOf(marker),end=text.indexOf('\n#### ',begin+marker.length);
  if(end<0)throw Error('现有章节结束不存在');
  text=text.slice(0,begin)+section+text.slice(end+1);
}else{
  const anchor='#### 预算文件读取权限恢复';
  if(!text.includes(anchor))throw Error('施工章节插入点不存在');
  text=text.replace(anchor,section+anchor);
}
text=text.replace('清单缺失时错误先于随工字段展示，正式提交继续受阻。','清单缺失时显示真实错误，正式提交继续受阻。固定随工及进度输入已按用户新决定移除。');
const row='| 2026-12-16 | '+state.version+' | 用户删除固定随工表，要求施工过程只按清单填写 | '+summary+'历史兼容保留 | '+released+' | '+evidence+' |';
const lines=text.split('\n'),existing=lines.findIndex(line=>line.includes('| '+state.version+' | 用户删除固定随工表'));
if(existing>=0)lines[existing]=row;
else{
  const start=lines.findIndex(line=>line.startsWith('## 11'));
  let at=-1;for(let i=start;i<lines.length;i++)if(lines[i].startsWith('| 2026-'))at=i;
  if(at<0)throw Error('维护行插入点不存在');lines.splice(at+1,0,row);
}
fs.writeFileSync(baseline,lines.join('\n'));
const html='<section id="process-checklist-only-20261216"><h2>施工过程仅按清单填写</h2><p>'+summary+detail+'</p><p>'+released+'。'+evidence+'</p></section>';
for(const file of ['D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html',path.resolve(directory,'../../docs/delivery/产品说明.html')]){
  let value=fs.readFileSync(file,'utf8');
  const pattern=/<section id="process-checklist-only-20261216">[\s\S]*?<\/section>/;
  value=pattern.test(value)?value.replace(pattern,html):value.replace('<main>','<main>'+html);
  if(!value.includes(html))throw Error('HTML未同步');fs.writeFileSync(file,value);
}
const handoff=path.resolve(directory,'../../docs/交付工单研发交接.md');
let handoffText=fs.readFileSync(handoff,'utf8');
const handoffNote='> 2026-12-16施工过程仅按清单填写。'+summary+released+'。'+evidence+'见.scratch/process-checklist-only。';
const pattern=/^> 2026-12-16施工过程仅按清单填写。.*$/m;
handoffText=pattern.test(handoffText)?handoffText.replace(pattern,handoffNote):handoffText.replace('\n','\n\n'+handoffNote+'\n');
fs.writeFileSync(handoff,handoffText);
const agents=workspace+'/AGENTS.md';
let agentsText=fs.readFileSync(agents,'utf8');
const entry='**施工过程仅按清单填写（2026-12-16）**：'+released+'。'+summary+'规格、两票及真实服务/DOM证据在 `C:/Users/AZP-G0568/.codex/worktrees/ais-process-checklist/aiservice-src/.scratch/process-checklist-only/`。';
const indexPattern=/^\*\*施工过程仅按清单填写（2026-12-16）\*\*：.*$/m;
agentsText=indexPattern.test(agentsText)?agentsText.replace(indexPattern,entry):agentsText.replace('### 需求侧资料',entry+'\n\n### 需求侧资料');
fs.writeFileSync(agents,agentsText);
console.log(JSON.stringify({version:state.version,released,baseline:true,html:2,handoff:true,index:true}));
