const fs=require('node:fs');
const root='D:/workbuddy数据/艾服务开发';
const marker='新建工单移除服务等级';
const note='新建交付工单删除服务等级手动选择，PC创建弹窗、手机建单及管理员共用创建同步，手机合同选择提示和重置引用同步清理。合同来源自动带入、既有工单编辑/详情/历史及SLA计算保留。release7720161494215232473 finished @b08eb198d8467581f4c2bd327579182506ff4d5a，error_logs=[]。15项相关回归、双端类型、全仓Oxlint/Stylelint、正式来源与Nest221/Vite6467通过，PC和手机实际表单隔离提交200并保留合同SLA-B，正式PC建单DOM与双入口新版资源核验通过，正式手机页面受短信登录门禁阻塞未验。生产业务写入与通知0，真机未验。提交钩子因Windows npm启动不可用未运行，已直接运行其双端类型及全仓Oxlint/Stylelint检查通过。在线基线副本未同步。';
const base=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';let s=fs.readFileSync(base,'utf8');if(!s.includes(marker)){const v=Math.max(...[...s.matchAll(/v3\.(\d+)/g)].map(m=>+m[1]))+1;s=s.replace('# 艾服务系统总基线','# 艾服务系统总基线\n\n> v3.'+v+' 修订（2026-12-17，'+marker+'）：'+note);fs.writeFileSync(base,s);}
const agents=root+'/AGENTS.md';s=fs.readFileSync(agents,'utf8');if(!s.includes('**'+marker)){s='**'+marker+'已上线（2026-12-17）**。'+note+' 证据ais-create-no-service-level/aiservice-src/.scratch/create-no-service-level/，索引.workbuddy/tasks/'+marker+'-2026-12-17.md。\n\n'+s;fs.writeFileSync(agents,s);}
const html='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';s=fs.readFileSync(html,'utf8');if(!s.includes('id="create-no-service-level"')){if(!s.includes('<main>'))throw Error('main missing');s=s.replace('<main>','<main><section id="create-no-service-level"><h2>2026-12-17 '+marker+'已上线</h2><p>'+note+'</p></section>');fs.writeFileSync(html,s);}
fs.writeFileSync(root+'/.workbuddy/tasks/'+marker+'-2026-12-17.md','# '+marker+'\n\n'+note+'\n\n工作树：C:/Users/AZP-G0568/.codex/worktrees/ais-create-no-service-level/aiservice-src\n\n证据：.scratch/create-no-service-level/verification.md、pc.json、mobile.json、production.json、release.json。\n');
console.log('共享基线、索引与页面流转说明已同步');
