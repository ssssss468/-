const fs=require('node:fs');
const root='D:/workbuddy数据/艾服务开发';
const marker='施工调试客户评价二维码位置修正';
const note='施工客户评价节点内恢复PNG二维码和复制按钮，提交后弹窗保留；调试客户评价任务节点及其复制按钮已随最新版本生效，复制失败或不支持显示保存PNG回退。正式URL/token、生成时机和已有评价后展示不变。基线01a97015，功能合并8ee1111，release7720327469303598345 finished @8ee1111c9a3bc46c62c176c48f14d59240afe419，error_logs=[]。真实组件覆盖施工/调试待评价、已评价、只读、320/390/1440、复制PNG成功、拒绝和不支持回退；正式已登录页面确认施工节点二维码与按钮在320/390/1440正常，新版JS命中复制逻辑。生产业务写入、通知和剪贴板操作0；真实手机原生剪贴板和真机交互未验。提交钩子Windows npm启动不可用，已手动执行双端类型、改动文件Oxlint、Stylelint、子系统来源、调试节点交互、提交后再编辑回归和Vite6465构建。';
const dir=root+'/.workbuddy/tasks/'+marker+'-2026-12-18.md';
fs.writeFileSync(dir,'# '+marker+'\n\n'+note+'\n\n证据：C:/Users/AZP-G0568/.codex/worktrees/customer-evaluation-qr-visible/.scratch/customer-evaluation-qr/。\n');
const agents=root+'/AGENTS.md';
let s=fs.readFileSync(agents,'utf8');
if(!s.includes('**'+marker+'已上线（2026-12-18）**')){
 s='**'+marker+'已上线（2026-12-18）**。'+note+' 索引.workbuddy/tasks/'+marker+'-2026-12-18.md。\n\n'+s;
 fs.writeFileSync(agents,s);
}
const html='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
s=fs.readFileSync(html,'utf8');
if(!s.includes('id="customer-evaluation-qr-position-20261218"')){
 if(!s.includes('<main>'))throw Error('main missing');
 s=s.replace('<main>','<main><section id="customer-evaluation-qr-position-20261218"><h2>2026-12-18 施工调试客户评价二维码位置修正</h2><p>'+note+'</p></section>');
 fs.writeFileSync(html,s);
}
const base=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
s=fs.readFileSync(base,'utf8');
if(!s.includes('> 2026-12-18 '+marker)){
 const version='v3.'+(Math.max(...[...s.matchAll(/v3\.(\d+)/g)].map(item=>Number(item[1])))+1);
 s=s.replace('# 艾服务系统总基线','# 艾服务系统总基线\n\n> '+version+' 修订（2026-12-18，'+marker+'）：'+note);
 fs.writeFileSync(base,s);
}
console.log('共享索引、基线和外部说明已同步');
