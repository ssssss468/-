import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const dir=import.meta.dirname;
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const publication=JSON.parse(execFileSync(cli,['apps','+release-get','--app-id','app_17jva2s4uvj','--release-id','7719811498324200633','--as','user','--jq','.data'],{encoding:'utf8',windowsHide:true}));
if(publication.status!=='finished'||publication.error_logs?.length)throw Error('Release not verified');
execFileSync('git',['diff','--quiet','24bc2c7',publication.commit_id,'--','client','server','shared','tests'],{windowsHide:true});
publication.testedCommit='24bc2c7';
publication.testedApplicationSourcesMatch=true;
await fs.writeFile(dir+'/publication.json',JSON.stringify(publication,null,2));
const root='D:/workbuddy数据/艾服务开发';
const key='H5同源打通正式上线与真实双向建单';
const summary='PC与H5管理建单列表及详情改为同一服务端工单ID和实时查询，移除正式列表对浏览器缓存/URL演示载荷的依赖。本人任务按真实平台人员分工、身份隔离缓存、主动及可见刷新、返回保留筛选，评审保持显式样例范围。用户原体验文件与生成器已定位并收口正式入口，移除用户1111等模拟身份。';
const evidence='release7719811498324200633 finished @118df93，包含本批24bc2c7且应用源码无差异，error_logs=[]。真实PC页面创建SC-065→H5同ID可见，真实H5创建SC-066→PC同ID可见；PC修改065后H5重开读到v3，整页刷新65条保留两单。本人27条任务、064详情及返回调试筛选通过，未派065执行详情403。两单均测试勿施工且停待关联项目，创建关联通知系统记录sent。24项DOM、21项任务/必填回归、9项调试到访及地址服务/展示核查、双端类型/全局lint/Nest187/Vite6423通过。';
const boundary='本次未办理现场签到/完工、客户验收或真实多账号转派接力；外部短信仍按原全量05票处理。在线基线实际跳转WorkBuddy登录，无编辑会话，未同步。';
const baselinePath=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
const before=await fs.readFile(baselinePath,'utf8');
if(!before.includes(key)){
 const match=before.match(/> 版本：v(\d+)\.(\d+)/);
 if(!match)throw Error('Baseline version missing');
 const version='v'+match[1]+'.'+(Number(match[2])+1);
 let next=before.replace(/> 版本：v\d+\.\d+/,`> 版本：${version}`);
 const at=next.indexOf('\n\n')+2;
 next=next.slice(0,at)+`> ${version} 修订（2026-12-16，${key}）：${summary}${evidence}${boundary}\n\n`+next.slice(at);
 const maintenance=next.indexOf('## 11. 维护记录');
 if(maintenance<0)throw Error('Maintenance section missing');
 const separator=next.indexOf('\n',next.indexOf('|---',maintenance))+1;
 const row=`| 2026-12-16 | ${version} | H5同源主会话 | ${key}，4票实施与原体验入口/生成器同步，双向同ID、v3详情回读和刷新权限实测 | 7719811498324200633 finished @118df93（含24bc2c7） | 本次065/066页面建单，24DOM及工程回归；多账号/外部SMS/现场交付未据此完成，在线副本登录阻塞 |\n`;
 next=next.slice(0,separator)+row+next.slice(separator);
 if(next.length<=before.length||!next.includes('v3.68'))throw Error('Baseline history preservation failed');
 await fs.writeFile(baselinePath,next);
 console.log('Baseline '+version+' recorded');
}
const indexPath=root+'/.workbuddy/tasks/H5工单列表同源-核查与任务索引-2026-12-16.md';
let index=await fs.readFile(indexPath,'utf8');
if(!index.includes(key)){
 const at=index.indexOf('\n')+1;
 index=index.slice(0,at)+`\n## 当前结果\n\n${summary}\n\n${evidence}\n\n${boundary}\n\n生产证据及范围见独立树.scratch/h5-order-list-source/verification.md，原核查和未开发状态为以下历史记录。\n\n`+index.slice(at);
 // The marker is used only to keep repeated closure runs idempotent.
 index=index.replace('## 当前结果','## 当前结果 · '+key);
 await fs.writeFile(indexPath,index);
}
const agentsPath=root+'/AGENTS.md';
let agents=await fs.readFile(agentsPath,'utf8');
agents=agents.replace(/^\| `H5工单列表同源-核查与任务索引-2026-12-16\.md` \|.*$/m,'| `H5工单列表同源-核查与任务索引-2026-12-16.md` | 已上线7719811498324200633 @118df93，PC/H5真实页面065/066双向同ID、v3详情及刷新权限通过；原体验文件与生成器已改正式入口，外部短信/多账号/现场交付未据此完成 |');
if(!agents.includes('**H5同源打通正式上线（2026-12-16）**')){
 const anchor=agents.indexOf('### 代码仓库文档（aiservice-src/）');
 const at=agents.indexOf('\n',anchor)+1;
 agents=agents.slice(0,at)+`\n**H5同源打通正式上线（2026-12-16）**：${summary}${evidence}${boundary}规格、4票、派单与验收在\`${dir}/\`。原截图外层已定位到Documents/Codex/2026-12-01旧文档outputs/aiservice-construction-h5-flow.html，输出和生成模板同步。其他执行入口核查无需重复定位这份外层文件，详情见outer-entry-audit.md。\n\n`+agents.slice(at);
}
await fs.writeFile(agentsPath,agents);
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=await fs.readFile(htmlPath,'utf8');
const start=html.indexOf('<section id="h5-order-list-source-audit-20261216"');
const end=start<0?-1:html.indexOf('</section>',start)+10;
if(start<0||end<10)throw Error('Derived HTML section missing');
const section=`<section id="h5-order-list-source-audit-20261216"><h2>PC与H5同源打通已上线</h2><p>${summary}</p><p>${evidence}</p><p>管理入口/delivery/m/home读取权限内全部已提交交付工单。正式本人任务/delivery/m按实际分工展示，待关联与未派单不提前成为本人待办。评审仅显式入口预览登记样例。</p><p>${boundary}</p></section>`;
await fs.writeFile(htmlPath,html.slice(0,start)+section+html.slice(end));
const handoffPath=process.cwd()+'/docs/交付工单研发交接.md';
const handoff=await fs.readFile(handoffPath,'utf8');
if(!handoff.includes('7719811498324200633')){
 await fs.writeFile(handoffPath,handoff+`\n\n## H5同源打通正式上线（2026-12-16）\n\n${summary}\n\n${evidence}\n\n${boundary}\n\n实现和验收见docs/delivery/h5-order-list-source.md及.scratch/h5-order-list-source/verification.md。生产测试仅操作新建065/066，保留待关联项目供复核。\n`);
}
const logPath=root+'/.workbuddy/memory/2026-12-16.md';
let log='';try{log=await fs.readFile(logPath,'utf8')}catch{}
if(!log.includes('7719811498324200633'))await fs.writeFile(logPath,log+`\n\n## ${key}\n\n${summary}\n\n${evidence}\n\n${boundary}\n`);
console.log('Shared index, handoff and derived HTML synchronized locally');
