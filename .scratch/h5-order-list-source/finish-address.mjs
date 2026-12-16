import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const dir=import.meta.dirname,root='D:/workbuddy数据/艾服务开发';
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const publication=JSON.parse(execFileSync(cli,['apps','+release-get','--app-id','app_17jva2s4uvj','--release-id','7719818073238506696','--as','user','--jq','.data'],{encoding:'utf8',windowsHide:true}));
if(publication.status!=='finished'||publication.error_logs?.length)throw Error('Release not finished');
execFileSync('git',['diff','--quiet','344e8b9',publication.commit_id,'--','client','server','shared','tests'],{windowsHide:true});
const proof=JSON.parse(await fs.readFile(dir+'/production-list-address.json','utf8'));
if(!proof.cardAddressMatches)throw Error('Actual page address not verified');
const original=JSON.parse(await fs.readFile(dir+'/publication.json','utf8'));
if(original.release_id!==publication.release_id)await fs.writeFile(dir+'/publication-initial.json',JSON.stringify(original,null,2));
publication.testedCommit='344e8b9';publication.testedApplicationSourcesMatch=true;
await fs.writeFile(dir+'/publication.json',JSON.stringify(publication,null,2));
await fs.writeFile(dir+'/publication-address.json',JSON.stringify(publication,null,2));
const key='H5管理列表地址补齐及最终复验';
const text=`${key}。管理列表接口批量返回本单保存的服务地址，历史或异常地址字段回退已有值，卡片恢复地址且不逐单取详情。release${publication.release_id} finished @${publication.commit_id.slice(0,7)}，error_logs=[]，应用源码与实测344e8b9一致。生产列表65条、065卡片与接口/交付字段地址一致，原PC→H5及H5→PC双向建单与v3回读结果保留。25项DOM、22项任务/建单/地址回归、双端类型/全局Oxlint/Nest189/Vite6425通过。本轮无新增建单或业务修改，多账号/外部短信/现场交付边界不变，在线副本实际登录阻塞。`;
const verification=dir+'/verification.md';
let document=await fs.readFile(verification,'utf8');
if(!document.includes(publication.release_id))await fs.writeFile(verification,document+`\n\n## 列表地址最终补齐\n\n${text}\n\n生产证据见production-list-address.json、production-final-readback.json和最终截图production-h5-verified.png。\n`);
const statusPath=dir+'/status.md';
document=await fs.readFile(statusPath,'utf8');
document=document.replace(/^\| 应用代码合并\/发布 \|.*$/m,`| 应用代码合并/发布 | finished | 最终release${publication.release_id} @${publication.commit_id.slice(0,7)}；首发7719811498324200633，均error_logs为空 |`);
await fs.writeFile(statusPath,document);
const baselinePath=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
document=await fs.readFile(baselinePath,'utf8');
if(!document.includes(key)){
 const version=document.match(/> 版本：v(\d+)\.(\d+)/);if(!version)throw Error('Missing version');
 const next='v'+version[1]+'.'+(Number(version[2])+1);
 document=document.replace(/> 版本：v\d+\.\d+/,`> 版本：${next}`);
 const start=document.indexOf('\n\n')+2;
 document=document.slice(0,start)+`> ${next} 修订（2026-12-16，${key}）：${text}\n\n`+document.slice(start);
 const section=document.indexOf('## 11. 维护记录');
 const at=document.indexOf('\n',document.indexOf('|---',section))+1;
 document=document.slice(0,at)+`| 2026-12-16 | ${next} | H5同源主会话 | ${key}，保留批量同源地址及两单真实链路 | ${publication.release_id} finished @${publication.commit_id.slice(0,7)} | 生产页面地址与接口字段同值，25DOM/22回归/工程通过，无新增写入；在线登录待同步 |\n`+document.slice(at);
 await fs.writeFile(baselinePath,document);
 console.log('Baseline '+next);
}
const indexPath=root+'/.workbuddy/tasks/H5工单列表同源-核查与任务索引-2026-12-16.md';
document=await fs.readFile(indexPath,'utf8');
if(!document.includes(publication.release_id)){
 const at=document.indexOf('\n')+1;
 await fs.writeFile(indexPath,document.slice(0,at)+`\n${text}\n`+document.slice(at));
}
const agentsPath=root+'/AGENTS.md';
document=await fs.readFile(agentsPath,'utf8');
document=document.replace(/^\| `H5工单列表同源-核查与任务索引-2026-12-16\.md` \|.*$/m,`| \`H5工单列表同源-核查与任务索引-2026-12-16.md\` | 最终上线${publication.release_id} @${publication.commit_id.slice(0,7)}，PC/H5真实页面065/066双向同ID、v3详情/刷新权限/卡片地址通过；原体验文件及生成器已改正式入口，外部短信/多账号/现场交付未据此完成 |`);
await fs.writeFile(agentsPath,document);
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
document=await fs.readFile(htmlPath,'utf8');
if(!document.includes(publication.release_id)){
 const start=document.indexOf('<section id="h5-order-list-source-audit-20261216"'),at=document.indexOf('</section>',start);
 if(start<0||at<0)throw Error('Derived section missing');
 await fs.writeFile(htmlPath,document.slice(0,at)+`<p>${text}</p>`+document.slice(at));
}
const handoff=process.cwd()+'/docs/交付工单研发交接.md';
document=await fs.readFile(handoff,'utf8');
if(!document.includes(publication.release_id))await fs.writeFile(handoff,document+`\n\n${text}\n`);
const logPath=root+'/.workbuddy/memory/2026-12-16.md';
document=await fs.readFile(logPath,'utf8');
if(!document.includes(publication.release_id))await fs.writeFile(logPath,document+`\n\n${text}\n`);
console.log('Final release and address proof recorded');
