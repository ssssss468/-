const fs=require('node:fs'),path=require('node:path');
const root='C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src';
const task=path.join(root,'.scratch/license-flow-repair-20261216');
const marker='软件授权旧流程贯通修复（2026-12-16）';
const release='release7719762543397162252 finished @8f5d7b9，error_logs=[]';
const summary='常规/特批纠正为真实常规软件授权流程，平台为平台功能申请流程，开放平台定义单独配置。动态控件、人员与部门、真实附件转审批文件、原申请人撤回与原编号修改重提、失败同键重试已集成。服务单位填写真实名称，旧9527目录仅作可重试建议。审批通过显示待授权，普通软件一份真实文件、MQTT逐通道文件、平台显式确认开通后才登记完成。没有自动生成激活码，也不把审批通过视为授权生效。';
const evidence='生产0/1/2/3定义分别41/41/32/18个申请人可填写控件，认证配置/列表/选项/人员目录/预检及8f5d7b9前端资源回读通过。生产三类创建表单DOM切换与服务单位可输入已验证，无业务提交。0.0.10于12:36审核发布，13:00应用身份approval:instance实际grant_status=1。当前生产申请0条，真实MAC/联系方式/有效授权文件、企业审批人接力、外部开通及软件生效未验收，原15—19票保持未闭环。开放平台独立申请及外部实际办理仍按原18票needs-info，不加入普通创建下拉。';
const note=`## ${marker}\n\n${release}。${summary}\n\n${evidence}\n\n双端类型、Oxlint、Nest/Vite构建、7组授权脚本及18组真实定义映射断言通过，隔离真实React验证含上传、保存重开、编辑重提与删除附件。证据在\`.scratch/license-flow-repair-20261216/\`。旧目录仍不可达，手填名称不会校验其目录成员资格。构建保留已有包体积与配置警告。\n`;
const handoff=path.join(root,'docs/交付工单研发交接.md');let hand=fs.readFileSync(handoff,'utf8');if(!hand.includes(marker))fs.appendFileSync(handoff,'\n'+note);
const baseline='D:/workbuddy数据/艾服务开发/.workbuddy/tasks/艾服务-需求流程基线.md';let b=fs.readFileSync(baseline,'utf8');let version;
if(!b.includes(marker)){
 const versions=[...b.matchAll(/v3\.(\d+)/g)].map(m=>Number(m[1]));version='v3.'+(Math.max(...versions)+1);
 b=b.replace(/> 版本：v3\.\d+/,`> 版本：${version}`);
 const anchor='> 唯一持续维护入口；文件名保留，避免已有任务书引用失效。';
 b=b.replace(anchor,anchor+`\n> ${version} 修订（2026-12-16，${marker}）：${release}。${summary}${evidence}`);
 const section='### 6.2 枚举与条件字段组';b=b.replace(section,note+'\n'+section);
 b=b.trimEnd()+`\n| 2026-12-16 | ${version} | 用户要求参考旧艾服务直接调整打通 | §6。${summary} | ${release} | ${evidence} |\n`;
 fs.writeFileSync(baseline,b);
}else version=(b.match(/> 版本：(v3\.\d+)/)||[])[1];
const html='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';let h=fs.readFileSync(html,'utf8');if(!h.includes('id="license-flow-repair-20261216"')){const sectionHtml=`<section id="license-flow-repair-20261216" style="margin:16px 16px 16px 300px;padding:16px;border:2px solid #2563eb;background:#eff6ff"><h2>${marker}</h2><p>${release}。</p><p>${summary}</p><p>${evidence}</p><p>旧目录失败时填写真实单位全称。详情待授权入口按普通文件、MQTT逐通道、平台开通确认分别办理。授权文件与申请附件独立，结果登记后重开显示原文件及办理记录。失败保留原申请，通过列表重新发起。驳回或撤回后原申请人可修改后重提，保留原编号。</p></section>`;h=h.replace('</style>','</style>'+sectionHtml);fs.writeFileSync(html,h);}
const index='D:/workbuddy数据/艾服务开发/AGENTS.md';let a=fs.readFileSync(index,'utf8');if(!a.includes('**软件授权旧流程修复（2026-12-16）**')){a=a.replace('### 代码仓库文档（aiservice-src/）','### 代码仓库文档（aiservice-src/）\n**软件授权旧流程修复（2026-12-16）**：'+release+'。服务单位真实名称手填、审批正确路由与动态资料、原编号修改重提、审批通过待授权及三类结果办理已上线。权限0.0.10已发布且tenant approval:instance实测授权。生产申请0条，真实申请/审批接力/有效文件与外部生效未验收，开放平台独立办理未完成。证据在独立树ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/，不能沿用下方历史审核中或目录强制成员校验作为当前状态。\n');fs.writeFileSync(index,a);}
const daily='D:/workbuddy数据/艾服务开发/.workbuddy/memory/2026-12-16.md';let d=fs.existsSync(daily)?fs.readFileSync(daily,'utf8'):'';if(!d.includes(marker))fs.appendFileSync(daily,'\n'+note);
const original='C:/Users/AZP-G0568/.codex/worktrees/ais-construction-exec-spec/aiservice-src/.scratch/data-flow-closure';
const follow=`\n## ${marker}\n\n${release}。${summary}\n\n${evidence}\n\n详细证据在C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/。历史缺权限与目录禁止手填状态已被当前修订覆盖，真实端到端复选框保持未完成。\n`;
for(const name of fs.readdirSync(path.join(original,'issues')).filter(n=>/^(15|16|17|18|19)-/.test(n))){const file=path.join(original,'issues',name);let text=fs.readFileSync(file,'utf8');if(!text.includes(marker)){text=text.replace(/^Execution:.*$/m,'Execution: released-8f5d7b9-production-role-and-external-validation-pending');fs.writeFileSync(file,text+follow);}}
const status=path.join(original,'status.md');if(!fs.readFileSync(status,'utf8').includes(marker))fs.appendFileSync(status,follow);
for(const name of ['spec.md','issues/01-source-and-form.md','issues/02-approval-mapping.md','issues/03-integration-and-results.md']){const f=path.join(task,name);let text=fs.readFileSync(f,'utf8').replace('Status: ready-for-agent','Status: needs-info');if(!text.includes('Execution: released-8f5d7b9'))text=text.replace('Status: needs-info','Status: needs-info\nExecution: released-8f5d7b9-production-role-and-external-validation-pending');if(!text.includes(marker))text+=follow;fs.writeFileSync(f,text);}
fs.writeFileSync(path.join(task,'release.md'),note+`\n发布前核对线上6731560与远端019e664，8f5d7b9完整差异保留并发功能。线上release commit与资源URL均8f5d7b9。此后文档提交不另发布产品代码。\n`);
fs.writeFileSync(path.join(task,'doc-sync.json'),JSON.stringify({at:new Date().toISOString(),version,release:'7719762543397162252',commit:'8f5d7b9',baseline,html,handoff},null,2));console.log(JSON.stringify({version,updated:true}));
