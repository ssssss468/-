import fs from 'node:fs/promises';
const root='D:/workbuddy数据/艾服务开发';
const indexPath=root+'/.workbuddy/tasks/H5工单列表同源-核查与任务索引-2026-12-16.md';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-h5-order-list-spec/aiservice-src/.scratch/h5-order-list-source';
const index=`# H5工单列表同源核查与任务索引

2026年12月16日，用户要求核查PC新建单为何未出现在截图H5，并一并检查相关页面，使用to-spec与to-tickets。

截图内嵌为评审预览，普通PC新单不会进入其样例集合。正式本人执行接口已读取到PC同ID工单，最终回读PC63条、本人27条、评审施工35条。064在PC和本人列表均存在，评审集合不存在。截图的具体新单编号与外层原型部署尚未确认。

另确认移动建单首页及其详情仍使用缓存快照，缺少服务端列表及详情回读。本人任务按真实人员分工，不能扩大到全部PC工单。064核查期间人员档案ID发生变化，首次403后转200，本会话未修改业务数据，身份稳定性尚需核对。

正式规格和4票位于独立树。

- [需求规格](${dir}/spec.md)
- [核查证据](${dir}/findings.md)
- [页面影响](${dir}/affected-pages.md)
- [01 入口范围](${dir}/issues/01-entry-scope.md)
- [02 管理列表及详情同源](${dir}/issues/02-submitted-orders.md)
- [03 本人任务反馈](${dir}/issues/03-assigned-tasks.md)
- [04 跨页面真实验收](${dir}/issues/04-cross-page-verification.md)

01、02、03可独立开始，04依赖前三票。既有员工短信认证任务由data-flow-closure原05票继续承接。分诊ready-for-agent，执行未开始，不代表已修复、已派代理或已发布。

本轮无生产写入或推送，未修改应用代码。在线总基线副本未同步，不以本地更新宣称在线已完成。
`;
await fs.writeFile(indexPath,index);
const baselinePath=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';
const original=await fs.readFile(baselinePath,'utf8');
if(!original.includes('H5工单列表同源核查与正式规格')){
 const current=original.match(/> 版本：v(\d+)\.(\d+)/);
 if(!current)throw Error('Baseline version missing');
 const version=`v${current[1]}.${Number(current[2])+1}`;
 const note=`> ${version} 修订（2026-12-16，H5工单列表同源核查与正式规格）：截图内嵌为评审样例列表，普通PC新单不进入场景映射；正式本人任务读取同一交付工单，按登录人员分工。生产最终PC63条、本人27条、评审施工35条，SC-064在PC/本人同ID可见。确认移动建单首页及详情仍用浏览器缓存快照，需接服务端权限内全部已提交记录及最新详情。入口范围、建单列表/详情、本人身份筛选刷新、跨页面真实验收形成4票，前三票独立、第四票依赖前三。既有员工短信认证沿用全量05票。064核查期间人员ID变化与首次403后转200留作身份复核，未按同名放宽权限。规格未开发发布，外层原型与用户具体新单尚未定位，详见H5工单列表同源-核查与任务索引-2026-12-16.md。\n`;
 let next=original.replace(/> 版本：v\d+\.\d+/,`> 版本：${version}`);
 const insertion=next.indexOf('\n',next.indexOf('> 唯一持续维护入口'))+1;
 next=next.slice(0,insertion)+note+next.slice(insertion);
 const maintenance=`\n| 2026-12-16 | ${version} | H5列表核查主会话 | H5工单列表同源核查与正式规格，评审/本人/管理提交范围澄清，缓存列表和详情缺口，4票及13处入口页面影响 | 核查源码81fdca1；线上7719796664571252017 finished @4d44f41 | 生产GET回读；本轮无写入发卡，未开发发布，外层原型和指定新单未定位，在线副本未同步 |\n`;
 const section=next.indexOf('## 11. 维护记录');
 if(section<0)throw Error('Maintenance section missing');
 const separator=next.indexOf('\n',next.indexOf('|---',section))+1;
 next=next.slice(0,separator)+maintenance+next.slice(separator);
 if(!next.includes('v3.66 修订')||next.length<=original.length)throw Error('Baseline preservation failed');
 await fs.writeFile(baselinePath,next);
 console.log('Baseline added '+version);
}
const agentsPath=root+'/AGENTS.md';
const agents=await fs.readFile(agentsPath,'utf8');
const entry='| `H5工单列表同源-核查与任务索引-2026-12-16.md` | 评审/正式本人/移动建单三范围核查，确认移动建单缓存列表与详情缺口，生产同ID回读与4票，尚未开发发布 |\n';
if(!agents.includes('`H5工单列表同源-核查与任务索引-2026-12-16.md`')){
 const at=agents.indexOf('| `ERP合同AKE-');
 if(at<0)throw Error('Index insertion missing');
 await fs.writeFile(agentsPath,agents.slice(0,at)+entry+agents.slice(at));
}
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';
const html=await fs.readFile(htmlPath,'utf8');
const section='<section id="h5-order-list-source-audit-20261216"><h2>H5工单列表同源核查与待开发调整</h2><p>2026年12月16日只读核查。评审预览仅显示登记场景，正式本人任务按登录人员分工，移动建单列表目标为管理权限内全部已提交交付工单。三者范围不同。</p><p>正式PC与本人任务已读到同ID的SC-202612-064。确认移动建单首页及详情仍使用浏览器缓存快照，服务端查询和最新详情回读待开发。入口说明、列表与详情、身份筛选刷新、跨页面真实验收已形成4票，尚未开发发布。</p><p>截图外层原型与用户具体新单未定位。064核查期间人员ID变化并由403转200，本会话无业务写入，不能据最终可读认定身份链路稳定。正式需求以总基线及H5工单列表同源核查索引为准。</p></section>';
if(!html.includes('id="h5-order-list-source-audit-20261216"')){
 const at=html.indexOf('</main>');
 if(at<0)throw Error('HTML main missing');
 await fs.writeFile(htmlPath,html.slice(0,at)+section+html.slice(at));
}
console.log('Index and derived HTML updated without application changes');
