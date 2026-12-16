const fs=require('node:fs');
const dir=__dirname,root='D:/workbuddy数据/艾服务开发';
const meta=JSON.parse(fs.readFileSync(dir+'/release.json','utf8')).data;
if(meta.status!=='finished'||meta.commit_id!=='aacaef340890613109cb42610e970660f701eb0a')throw Error('release not verified');
const info='release'+meta.release_id+' finished @'+meta.commit_id.slice(0,7)+'，error_logs=[]';
const rule='服务商确认“查看工单”和PC“查看详情”共同基础、物料和服务信息统一使用同一个只读组件；字段名称、顺序、日期、空值、物料编码与清单/交底链接同时更新。两个HTTP入口保留任务权限与PC权限，底层同用交付字段服务，不扩大管理权限。工单服务等级优先当前值后来源，施工要求为空不当作无需施工；两端补齐预期施工时间并统一格式。弹窗每次打开重新读取最新资料，失败隐藏旧成功内容并可重试。行政区、经纬度、运营方、联系人保留既有口径，不把截图红框当删除指令。PC编辑、群确认提交、服务商专有元信息/附件及派单推送不改变。';
const file=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';let b=fs.readFileSync(file,'utf8');
let state=fs.existsSync(dir+'/doc-sync.json')?JSON.parse(fs.readFileSync(dir+'/doc-sync.json','utf8')):null;
if(!state){const nums=[...b.matchAll(/v3\.(\d+)/g)].map(m=>Number(m[1]));state={version:'v3.'+(Math.max(...nums)+1)};}
const marker='ticket-details-sync';
if(!b.includes('查看工单同源只读字段（'+marker+'）')){
 const oldRows=b.split('\n').filter(l=>l.startsWith('| 2026-'));
 b=b.replace(/^> 版本：v3\.\d+/m,'> 版本：'+state.version);
 b=b.replace(/(^> 版本：[^\n]*\n)/m,'$1> '+state.version+' 修订（2026-12-16，查看工单同源只读字段（'+marker+'））：'+rule+' '+info+'。生产058两入口只读比较与21字段隔离DOM、错误重试和窄屏证据见'+marker+'。\n');
 b=b.replace(/(### 4\.3 服务商与施工[^\n]*\n)/,'$1\n- '+rule+' '+info+'。完整规格及两票见 `.scratch/ticket-details-sync/`。\n');
 const row='| 2026-12-16 | '+state.version+' | 用户截图询问查看工单为何未与PC详情同步，并调用to-spec/to-tickets | '+rule+' | '+info+'，保留82980ea PC执行与8bf4ac7群推送修复 | 生产058两入口21共同字段/物料/链接逐项相同，数据revision1未修改；真实组件DOM关闭重开、错误重试、390/PC及历史空值通过，双端类型/lint/Stylelint/Nest185/Vite6391与既有文件回归通过。专用任务鉴权源码未变；非管理员真实账号接力、业务提交和通知未本轮实测；在线副本待同步 |\n\n';
 b=b.replace('后续每次更新须补：',row+'后续每次更新须补：');
 for(const line of oldRows)if(!b.includes(line))throw Error('history lost');fs.writeFileSync(file,b);
}
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';let h=fs.readFileSync(htmlPath,'utf8');if(!h.includes('id="ticket-details-sync"')){const section='<section id="ticket-details-sync"><h2>2026-12-16 查看工单与PC详情共同字段同步</h2><p>'+rule+'</p><p>'+info+'。生产058只读逐项比较；隔离故障与刷新不等于业务提交或群成员接力验收。</p></section>';h=h.replace('<main>','<main>'+section);fs.writeFileSync(htmlPath,h);}
const indexPath=root+'/AGENTS.md';let a=fs.readFileSync(indexPath,'utf8');if(!a.includes('| `.scratch/ticket-details-sync/` |')){a=a.replace('| `docs/delivery/` |','| `.scratch/ticket-details-sync/` | 查看工单与PC详情21共同字段统一只读组件，弹窗重开刷新与错误重试已上线。'+info+'，规格两票/隔离DOM/生产058只读对照在 `C:/Users/AZP-G0568/.codex/worktrees/ais-ticket-details-sync/aiservice-src/.scratch/ticket-details-sync/`。保留各自任务/PC鉴权；无业务写入或发卡。 |\n| `docs/delivery/` |');fs.writeFileSync(indexPath,a);}
if(!state.done)fs.appendFileSync(root+'/.workbuddy/memory/2026-12-16.md','\n- '+state.version+' 工单详情共同字段修复：'+info+'。两HTTP入口底层同服务但前端列表分叉；现共同组件21字段，生产058只读比较通过，弹窗重开/错误重试/窄屏通过，未修改业务单或发卡。规格证据在ais-ticket-details-sync独立树，在线副本登录待同步。\n');
state={...state,done:true,release:meta.release_id,commit:meta.commit_id,baseline:true,html:true,index:true,onlineSynced:false};fs.writeFileSync(dir+'/doc-sync.json',JSON.stringify(state,null,2)+'\n');console.log(JSON.stringify(state));
