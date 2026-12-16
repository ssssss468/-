const fs=require('node:fs'),path=require('node:path');
const scratch=__dirname,workspace='D:/workbuddy数据/艾服务开发';
const baseline=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';
const receipt=fs.existsSync(scratch+'/release.json')?JSON.parse(fs.readFileSync(scratch+'/release.json','utf8')).data:null;
const release=receipt?.status==='finished'?`release${receipt.release_id} finished @${receipt.commit_id.slice(0,7)}，error_logs=[]`:'本地开发及隔离验收已完成，待主会话统一发布';
const description='调试要求统一为需调试、无需调试。需调试采用原线下完整流程，ERP 0映射onsite、1映射none，历史remote按onsite读取及后续办理。';
const boundary='72项来源/任务/转派/子系统及页面测试、85调试服务断言、107签退断言、双端类型、lint、Nest/Vite及真实React+真实服务HTTP DOM通过。生产仅只读核验，未冒充真实定位、客户扫码或通知实收全链验收。';
let text=fs.readFileSync(baseline,'utf8');
let state=fs.existsSync(scratch+'/doc-sync.json')?JSON.parse(fs.readFileSync(scratch+'/doc-sync.json','utf8')):null;
if(!state){
  const version=text.match(/> 版本：v(\d+)\.(\d+)/);
  if(!version)throw Error('总基线版本头不存在');
  state={version:`v${version[1]}.${Number(version[2])+1}`};
  text=text.replace(version[0],'> 版本：'+state.version);
  fs.writeFileSync(scratch+'/doc-sync.json',JSON.stringify(state,null,2));
}
const marker='#### 4.3.1.5 调试要求合并（2026-12-16）';
const section=marker+'\n\n'+
  '- 2026-12-16用户明确决定。'+description+'本节覆盖旧线上调试免现场签到、签退和回程的分支。\n'+
  '- PC合同档案、PC/H5新建、基本信息、项目关联、服务商确认、H5整单和外部转派全部统一两种文案，评审下拉同步，旧评审链接兼容。\n'+
  '- 需调试先预约、关联正式子系统、真实定位签到。保留核查、设备调试、培训、回单、客户评价、外派审核、全局暂存签退、再次定位签到和独立回程。历史未提交remote单后续须有效签到，已提交回单、客户确认、审核及固定二维码保留，不补造到访记录。\n'+
  '- Base需调试及旧线上/线下/远程/上门文本归一onsite。未知或空描述不能误作无需调试，维持draft可用性边界。因列非空而保留的存储兜底值不代表来源已明确。\n'+
  '- 调试来源歧义已按用户本次决定收口。验收要求的线上、线下模板保持独立，原data-flow-closure票02的验收部分仍未解决。施工、派单权限、通知收件人和既有无调试跳过规则保持。\n'+
  '- '+release+'。'+boundary+'规格及三票位于C:/Users/AZP-G0568/.codex/worktrees/ais-debug-required/aiservice-src/.scratch/debug-required/。\n\n';
if(text.includes(marker)){
  const start=text.indexOf(marker),end=text.indexOf('\n#### ',start+marker.length);
  const fallback=text.indexOf('\n### ',start+marker.length);
  const stop=end>=0&&fallback>=0?Math.min(end,fallback):Math.max(end,fallback);
  if(stop<0)throw Error('合并章节结束锚点不存在');
  text=text.slice(0,start)+section+text.slice(stop+1);
}else{
  const anchor='#### 4.3.2 ';
  const at=text.indexOf(anchor);
  if(at<0)throw Error('调试要求章节插入点不存在');
  text=text.slice(0,at)+section+text.slice(at);
}
const lines=text.split('\n');
for(let index=0;index<lines.length;index++){
  if(lines[index].startsWith('- ')){
    lines[index]=lines[index].replace('远程调试不增加现场签到。','需调试统一采用现场签到，见§4.3.1.5。')
      .replace('远程不增加现场签到。','需调试统一采用现场签到，见§4.3.1.5。')
      .replace('远程、只读、未签到和回单后不提供签退。','只读、未签到和回单后不提供签退，旧remote按需调试办理。')
      .replace('远程调试不显示现场步骤。','所有需调试均显示现场步骤。')
      .replace('远程不展示现场专用节点。','需调试均展示签到和回程节点。');
  }
  if(lines[index].startsWith('**主线**'))lines[index]=lines[index].replace('线上/线下调试','需调试执行');
  if(lines[index].startsWith('**当前建单门槛'))lines[index]=lines[index].replace('ERP细分、项目关联后调试分流及验收任务生成仍待票02收口','调试来源已按§4.3.1.5合并为需调试/无需调试，验收模板细分及任务生成仍待原票02收口');
  if(lines[index].startsWith('| 调试执行 |'))lines[index]=lines[index].replace('线上/线下调试信息填写','需调试统一按现场流程填写');
  if(lines[index].startsWith('| `debugMode` |'))lines[index]='| `debugMode` | `onsite/none`，需调试/无需调试，历史remote兼容onsite，须与合同规范语义一致 | shared/delivery-source/debug-mode.ts及创建校验 |';
}
text=lines.join('\n');
text=text.replace(/三项要求的历史ERP字段：[^\n]+/,'三项要求的历史ERP字段：施工 `F_QWZE_Combo_8ls`，调试 `F_QWZE_Combo_izf`，验收 `F_QWZE_Combo_fmu`。施工0需/1无需，调试0需/1无需，验收0线上/1线下/2无需。2026-12-16用户已确定调试合并，0需调试采用原线下流程。验收模板仍未细分，不能将计划视为已生效配置。');
const note='> '+state.version+' 修订（2026-12-16，调试要求合并）：'+description+release+'。历史记录与固定二维码保留，适用页面和执行统一，验收要求独立，详见§4.3.1.5。';
const noteRegex=new RegExp('^> '+state.version.replace('.','\\.')+' 修订（2026-12-16，调试要求合并）：.*$','m');
if(noteRegex.test(text))text=text.replace(noteRegex,note);
else text=text.replace(/(> 版本：[^\n]+\n)/,'$1'+note+'\n');
const row='| 2026-12-16 | '+state.version+' | 用户要求需调试、无需调试合并并派单开发测试 | §4.3.1.5，所有页面/ERP/Base/历史兼容/统一现场执行 | '+release+' | '+boundary+' |';
const rows=text.split('\n');
const rowIndex=rows.findIndex(line=>line.includes('| '+state.version+' | 用户要求需调试、无需调试合并'));
if(rowIndex>=0)rows[rowIndex]=row;
else{
  const sectionIndex=rows.findIndex(line=>line.startsWith('## 11'));
  let last=-1;
  for(let i=sectionIndex;i<rows.length;i++)if(rows[i].startsWith('| 2026-'))last=i;
  if(last<0)throw Error('维护台账插入点不存在');
  rows.splice(last+1,0,row);
}
fs.writeFileSync(baseline,rows.join('\n'));
const htmlSection='<section id="debug-required-20261216"><h2>2026-12-16 调试要求统一</h2><p>'+description+
  '本节覆盖下文旧线上与线下调试分流说明。验收要求的线上和线下模板继续使用各自规则。</p><p>覆盖合同维护、PC/H5新建、PC详情、项目关联、服务商确认、H5整单及外部转派。需调试统一预约、关联、定位签到、核查、设备调试、培训、回单、客户评价、外派审核、暂存签退、再次签到和回程。已提交历史资料与固定二维码保留，不补造到访。</p><p>'+
  release+'。'+boundary+'</p></section>';
for(const file of ['D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html',path.resolve(scratch,'../../docs/delivery/产品说明.html')]){
  let html=fs.readFileSync(file,'utf8');
  const regex=/<section id="debug-required-20261216">[\s\S]*?<\/section>/;
  html=regex.test(html)?html.replace(regex,htmlSection):html.replace('<main>','<main>'+htmlSection);
  fs.writeFileSync(file,html);
  if(!html.includes(htmlSection))throw Error('HTML同步未命中 '+file);
}
const handoff=path.resolve(scratch,'../../docs/交付工单研发交接.md');
let handoffText=fs.readFileSync(handoff,'utf8');
const handoffNote='> 2026-12-16调试要求合并。'+description+release+'。规格及三票见.scratch/debug-required。'+boundary;
const handoffRegex=/^> 2026-12-16调试要求合并。.*$/m;
handoffText=handoffRegex.test(handoffText)?handoffText.replace(handoffRegex,handoffNote):handoffText.replace('\n','\n\n'+handoffNote+'\n');
fs.writeFileSync(handoff,handoffText);
const agents=workspace+'/AGENTS.md';
let agentsText=fs.readFileSync(agents,'utf8');
const indexNote='**调试要求合并（2026-12-16）**：'+release+'。需调试（兼容旧remote/onsite）统一走原线下流程，ERP0/1直接映射。规格、三票、全页面影响与真实服务/DOM验证在 `C:/Users/AZP-G0568/.codex/worktrees/ais-debug-required/aiservice-src/.scratch/debug-required/`，生产完整定位/扫码/收卡链未本轮实测。';
const agentsRegex=/^\*\*调试要求合并（2026-12-16）\*\*：.*$/m;
agentsText=agentsRegex.test(agentsText)?agentsText.replace(agentsRegex,indexNote):agentsText.replace('### 需求侧资料',''+indexNote+'\n\n### 需求侧资料');
fs.writeFileSync(agents,agentsText);
console.log(JSON.stringify({version:state.version,release,baselineUpdated:true,htmlUpdated:2,handoffUpdated:true,indexUpdated:true}));
