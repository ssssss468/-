const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const workspace='D:/workbuddy数据/艾服务开发';
const release=JSON.parse(fs.readFileSync(path.join(__dirname,'release.json'),'utf8').replace(/^\uFEFF/,'')).data;
const api=JSON.parse(fs.readFileSync(path.join(__dirname,'results/production-after.json'),'utf8'));
const browser=JSON.parse(fs.readFileSync(path.join(__dirname,'results/production-browser.json'),'utf8'));
assert.equal(release.status,'finished');
assert.deepEqual(release.error_logs,[]);
assert.equal(release.commit_id,api.commit);
assert.equal(release.commit_id,browser.commit);
assert(api.sameConstructionRevision&&api.sameDebuggingRevision,'064 revisions remained unchanged');
const marker='手机办理字段精简正式发布（2026-12-16）';
const message=`手机办理字段精简已上线，release${release.release_id} finished @${release.commit_id}，error_logs=[]。按用户最新“发布”指令执行，真实手机未验收。首页卡片去合同号，完整详情保留，空联系人行隐藏；任务详情去重复身份说明，摘要已有四项不重复，空可选行隐藏，工单标题和有值资料保留；施工调试去固定教程和重复说明，保留未保存、错误、权限、历史及客户评价入口。保留并发子系统、客户评价、详情排序和生产事务锁兼容修复，相对最新生产仅六个前端文件。最终180项回归、双端类型/全仓lint/来源/Nest/Vite及七项隔离组件浏览器通过，正式页面${browser.checks.length}项只读回查通过，正式66条工单及064两任务读取正常，施工/调试revision10未变，未写业务或发通知。六票整体手机改版未因此完成，真机及完整现场链未据此验收。在线基线副本未同步。证据位于ais-h5-production-cleanup/aiservice-src/.scratch/h5-production-cleanup/publication.md及results。`;
const baselinePath=path.join(workspace,'.workbuddy/tasks/艾服务-需求流程基线.md');
let baseline=fs.readFileSync(baselinePath,'utf8');
if(!baseline.includes(marker)){
  const next=Math.max(...[...baseline.matchAll(/\bv3\.(\d+)\b/g)].map(m=>Number(m[1])))+1;
  const titleEnd=baseline.indexOf('\n')+1;
  baseline=baseline.slice(0,titleEnd)+`\n> v3.${next} 修订，${marker}。${message}\n`+baseline.slice(titleEnd);
  baseline=baseline.replace(/> 版本：v3\.\d+/,`> 版本：v3.${next}`);
  fs.writeFileSync(baselinePath,baseline);
  console.log('Baseline v3.'+next);
}
const sharedIndex=path.join(workspace,'.workbuddy/tasks/手机办理字段精简-生产候选-2026-12-16.md');
let index=fs.readFileSync(sharedIndex,'utf8');
if(!index.includes(marker))fs.writeFileSync(sharedIndex,`# ${marker}\n\n${message}\n\n以下保留候选及先前验收条件的历史记录，当前状态以上方为准。\n\n`+index);
for(const target of [path.join(workspace,'AGENTS.md'),path.join(workspace,'.workbuddy/memory/2026-12-16.md'),path.resolve('docs/交付工单研发交接.md')]){
  const text=fs.existsSync(target)?fs.readFileSync(target,'utf8'):'';
  if(text.includes(marker))continue;
  if(target.endsWith('AGENTS.md')){
    const first=text.indexOf('\n')+1;
    fs.writeFileSync(target,text.slice(0,first)+`\n**${marker}**：${message}\n`+text.slice(first));
  }else fs.appendFileSync(target,`\n\n## ${marker}\n\n${message}\n`);
}
const externalPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
let html=fs.readFileSync(externalPath,'utf8');
if(!html.includes('h5-production-cleanup-published-20261216')){
  const section=`<section id="h5-production-cleanup-published-20261216"><h2>${marker}</h2><p>${message}</p></section>`;
  html=html.includes('</main>')?html.replace('</main>',section+'</main>'):html+section;
  fs.writeFileSync(externalPath,html);
}
console.log(JSON.stringify({release:release.release_id,commit:release.commit_id,browserChecks:browser.checks.length,realPhone:false}));
