const fs=require('node:fs'),path=require('node:path');
const dir=__dirname,repo=path.resolve(dir,'../..'),workspace='D:/workbuddy数据/艾服务开发';
const canonical=workspace+'/aiservice-src/.scratch/pc-execution-h5-alignment';
const releaseFile=path.join(dir,'release.json');
const receipt=fs.existsSync(releaseFile)?JSON.parse(fs.readFileSync(releaseFile,'utf8')).data:null;
for(const relative of ['spec.md','issues/01-dispatch-in-details.md','issues/02-shared-execution-views.md','issues/03-cross-client-regression.md','issues/04-storage-link-readback.md']){
 const target=path.join(dir,relative);
 if(!fs.existsSync(target)){fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(canonical,relative),target);}
 let text=fs.readFileSync(target,'utf8');
 text=text.replace(/Execution: [^\n]+/,'Execution: '+(receipt?.status==='finished'?'published-live-feature-verified':'live-feature-verification-passed'));
 const marker='## 2026-12-16 真实工单联验结果';
 if(text.includes(marker))text=text.slice(0,text.indexOf(marker)).trimEnd();
 text+='\n\n'+marker+'\n\n本次功能联验已通过。SC-202612-063在既有苏柳方身份下完成H5暂存重开、PC同单回读、详情协助派单和真实附件上传下载。测试新增备注与工单附件引用已恢复。施工、调试、管理查看由该账号合法兼任，未假扮其他账号。验收要求与办理人只读回显正确。详情通知真实发苏柳方一次，生产队列sent。原完整工单的现场完工、审核与客户确认尚未验收，不作为本次页面改动已通过结论。逐项证据见verification.md及live-*.json。\n\n最终候选基于862efb3，保留最新施工过程只按清单填写与授权增量。旧随工仅在共用组件的只读历史区保留。真实附件失败自主新增04票并修复，新旧图片实际返回image/png。工程27项、85项调试服务、任务与来源门禁、11项派单和16项执行DOM通过。\n';
 text=text.replace('本轮完成规格与任务发布，未实现、未验收。','规格初始阶段尚未实现，当前进展以文末最新验收记录为准。');
 text=text.replace('最终候选基于862efb3，保留最新施工过程只按清单填写与授权增量。','最终发布保留施工清单、协助两段派单、跨天暂存及授权全部已上线增量。');
 if(receipt?.status==='finished')text+='\n正式release'+receipt.release_id+' finished @'+receipt.commit_id.slice(0,7)+'，error_logs=[]。正式域名页面复测通过，版本完全一致，附件缩略图真实加载，H5暂存历史1→2，PC回读同次记录。见published-verification.json。\n';
 fs.writeFileSync(target,text);
 fs.writeFileSync(path.join(canonical,relative),text);
}
const status=receipt?.status==='finished'?`release${receipt.release_id} finished @${receipt.commit_id.slice(0,7)}，error_logs=[]`:'真实工单功能联验已通过，待正式发布';
const summary='PC调试派单、协助填写、补发及内外转派放到工单信息；轨迹施工、调试、验收共用最新H5执行展示。保留施工仅按清单填写，旧随工和进度在只读历史区保留。';
const evidence='生产SC-063本人H5暂存重开与PC回读、真实附件上传/存储GET、详情协助派单通过，苏柳方通知sent。真实测试发现附件重复应用路径返回HTML，自主补票并修复四类上传及既有附件展示。测试备注及新增引用已恢复。27项业务、85项调试服务、11+16项DOM与双端类型/lint/Nest/Vite通过。';
const boundary='未代填现场完工、客户扫码或冒充独立多人员接力，全交付链不据本次功能测试认定完成。';
const handoff=repo+'/docs/交付工单研发交接.md';
let hand=fs.readFileSync(handoff,'utf8');
const heading='## 2026-12-16 PC 工单详情与 H5 执行区同步';
const start=hand.indexOf(heading);
const next=start>=0?hand.indexOf('\n##',start+heading.length):-1;
const tail=next>=0?hand.slice(next):'';
if(start>=0)hand=hand.slice(0,start).trimEnd();
hand+='\n\n'+heading+'\n\n'+summary+status+'。\n\n'+evidence+boundary+'规格、四票及实测证据见`.scratch/pc-execution-h5-alignment/verification.md`。\n'+tail;
fs.writeFileSync(handoff,hand);
const baseline=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
let b=fs.readFileSync(baseline,'utf8');
const syncFile=dir+'/doc-sync.json';
let state=fs.existsSync(syncFile)?JSON.parse(fs.readFileSync(syncFile,'utf8')):null;
if(!state){
 const current=b.match(/> 版本：v(\d+)\.(\d+)/);if(!current)throw Error('missing version');
 state={version:`v${current[1]}.${Number(current[2])+1}`};fs.writeFileSync(syncFile,JSON.stringify(state,null,2));
 b=b.replace(current[0],'> 版本：'+state.version);
}
const note='> '+state.version+' 修订（2026-12-16，PC执行区真实验证与发布）：'+summary+status+'。'+evidence+boundary;
const notePattern=new RegExp('^> '+state.version.replace('.','\\.')+' 修订（2026-12-16，PC执行区真实验证与发布）：.*$','m');
b=notePattern.test(b)?b.replace(notePattern,note):b.replace(/(> 版本：[^\n]+\n)/,'$1'+note+'\n');
b=b.replace(/^2026-12-16 本地候选已集成验证：PC工单详情中，.*$/m,summary+status+'。'+evidence+boundary+'详见aiservice-src/.scratch/pc-execution-h5-alignment/verification.md。');
b=b.replace(/^PC调试派单、协助填写、补发及内外转派放到工单信息；轨迹施工、调试、验收共用最新H5执行展示。.*$/m,summary+status+'。'+evidence+boundary+'详见aiservice-src/.scratch/pc-execution-h5-alignment/verification.md。');
const lines=b.split('\n');
const row='| 2026-12-16 | '+state.version+' | 用户要求真实测试通过后发布PC执行区同步 | '+summary+'附件问题自主补04票 | '+status+' | '+evidence+boundary+' |';
const found=lines.findIndex(l=>l.includes('| '+state.version+' | 用户要求真实测试通过后发布PC执行区同步'));
if(found>=0)lines[found]=row;
else{let at=-1;for(let i=lines.findIndex(l=>l.startsWith('## 11'));i<lines.length;i++)if(lines[i].startsWith('| 2026-'))at=i; if(at<0)throw Error('missing maintenance table');lines.splice(at+1,0,row);}
fs.writeFileSync(baseline,lines.join('\n'));
const section='<section id="pc-execution-h5-alignment-20261216"><h2>PC详情派单与H5执行区同步</h2><p>'+summary+status+'。</p><p>'+evidence+boundary+'</p></section>';
for(const file of ['D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html',repo+'/docs/delivery/产品说明.html']){
 let html=fs.readFileSync(file,'utf8');
 const p=/<section id="pc-execution-h5-alignment-20261216">[\s\S]*?<\/section>/;
 html=p.test(html)?html.replace(p,section):html.replace('<main>','<main>'+section);
 if(!html.includes(section))throw Error('HTML sync failed');fs.writeFileSync(file,html);
}
const agents=workspace+'/AGENTS.md';
let index=fs.readFileSync(agents,'utf8');
const entry='**PC详情派单与H5执行区同步（2026-12-16）**：'+status+'。'+summary+'SC-063真实暂存、附件与苏柳方通知回执通过，完整现场交付链未据此认定。规格、四票及证据在`C:/Users/AZP-G0568/.codex/worktrees/ais-pc-execution-integration/aiservice-src/.scratch/pc-execution-h5-alignment/`。';
const p=/^\*\*PC详情派单与H5执行区同步（2026-12-16）\*\*：.*$/m;
index=p.test(index)?index.replace(p,entry):index.replace('### 需求侧资料',entry+'\n\n### 需求侧资料');
fs.writeFileSync(agents,index);
for(const file of ['verification.md','release.json','release-comparison.md','published-verification.json','live-production-readback.json','live-final-candidate.json','live-upload-cross-client.json','live-production-roundtrip.json','live-assist-submit.json','latest-release-retention.json','online-sync.json']){
 if(fs.existsSync(path.join(dir,file)))fs.copyFileSync(path.join(dir,file),path.join(canonical,file));
}
console.log({version:state.version,status});
