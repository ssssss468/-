const fs=require('node:fs');const assert=require('node:assert/strict');
const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);assert.ok(release.commit_id.startsWith('46af6e1'));
const workspace='D:/workbuddy数据/艾服务开发';
const file=workspace+'/.workbuddy/tasks/艾服务-需求流程基线.md';let text=fs.readFileSync(file,'utf8');
const oldRows=text.split('\n').filter(x=>x.startsWith('| 2026-'));
const alreadySynced=text.includes('#### 4.3.1.4 施工、调试与验收节点文字状态');
const match=text.match(/> 版本：v(\d+)\.(\d+)，/);assert.ok(match);const version='v'+match[1]+'.'+(Number(match[2])+(alreadySynced?0:1));
const description='施工、调试、验收每个节点增加已完成/未完成文字；施工三列卡片、六节点两行，调试横滑保留。选中蓝色与完成绿色分离，状态按已持久化办理事实；签退不撤销签到记录。';
if(!alreadySynced){
text=text.replace(match[0],'> 版本：'+version+'，');
text=text.replace(/(> 版本：[^\n]+\n)/,'$1> '+version+' 修订（2026-12-16）：'+description+'release'+release.release_id+' finished @46af6e1，error_logs=[]。保留并发调试预约签到761423b，规格和验证见task-node-status。\n');
const replacements=[
 ['施工和调试各节点单行横向滑动，当前节点自动滚入可视范围，编号和名称保持对齐；进度优先显示。','施工节点按顺序三列卡片排列，六节点分两行、五节点保留空位；调试保留单行横向滑动和当前节点自动滚入可视范围。每个节点在名称下显示已完成/未完成，进度优先显示。'],
 ['施工与调试进度使用同样的水平滚动节点，当前节点滚入可视范围，窄屏不造成整页横向溢出。完成标记只表示该节点有相应记录，不改变任务权限或提交状态。','施工进度使用三列卡片，调试保留水平滚动节点，窄屏不造成整页横向溢出。每个节点增加文字状态，蓝色为当前节点，已完成为绿色、未完成为灰色。完成标记只表示对应已保存办理事实，不改变任务权限或提交状态。']
];for(const [before,after] of replacements){assert.ok(text.includes(before));text=text.replace(before,after);}
const section='#### 4.3.1.4 施工、调试与验收节点文字状态（2026-12-16，'+version+'）\n\n'+
'- '+description+'施工排列顺序仍为预约上门、签到、施工前影像、施工过程影像、完工影像、验收；无需客户验收时隐藏第六节点。\n'+
'- 施工预约取appointmentAt，签到取有效签到，三个影像节点取submittedAt，客户验收取customerReceivedAt；仅上传或暂存不算影像正式完成，页面明确说明提交后标记。\n'+
'- 调试预约取appointmentAt，签到取已有到访，前三个服务任务取done，客户评价取customerAt，暂存签退取最新到访outAt，回程取returnPunch。再次到访后最新签退可为未完成，原签到记录保留；远程不展示现场专用节点。\n'+
'- 验收当前为验收资料提交一个节点，取state=complete；附件上传和暂存不推进。未保存草稿和当前查看节点不改变完成状态；退回按服务端本轮清理后的事实显示。\n'+
'- release'+release.release_id+' finished @46af6e1，error_logs=[]；双端类型、源码/样式lint、Nest/Vite、任务/来源门禁、73调试服务断言通过。实际React模拟HTTP手机320/375/430宽18组及再次到访、退回、只读、PC复用验证通过；本次未代填生产办理，不称生产全流程验收。规格与证据：C:/Users/AZP-G0568/.codex/worktrees/ais-task-node-status/aiservice-src/.scratch/task-node-status/。\n\n';
assert.ok(text.includes('#### 4.3.2 '));text=text.replace('#### 4.3.2 ',section+'#### 4.3.2 ');
text+='\n| 2026-12-16 | '+version+' | 用户要求三类任务每个节点有已完成/未完成状态并改善施工多节点排版 | 施工三列卡片，调试横滑加文字，验收单节点状态，签退保留签到完成；正文§4.3.1同步 | release'+release.release_id+' finished @46af6e1，error_logs=[]，保留761423b | 三宽度18组DOM页面、到访/退回/只读/PC复用、任务/来源回归、73调试服务断言、双端类型/lint/Nest/Vite通过；生产资源回读，不代填业务验收 |\n';
for(const row of oldRows)assert.ok(text.split('\n').includes(row));fs.writeFileSync(file,text);
}
const htmlFile='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';let html=fs.readFileSync(htmlFile,'utf8');
html=html.replace('施工节点与调试节点采用单行横向滚动、编号圆点及当前节点强调。','施工节点采用三列卡片、六节点两行；调试节点保留单行横向滚动、编号圆点及当前节点强调。各节点名称下独立显示已完成/未完成文字。');
const htmlSection='<section id="task-node-status-20261216"><h2>施工、调试、验收每节点完成状态（2026-12-16）</h2><p>'+description+'</p><p>施工顺序为预约上门、签到、施工前影像、施工过程影像、完工影像、验收，无需客户验收时隐藏末项。施工影像在正式提交施工资料后标记完成，暂存仍未完成；客户验收以真实确认时间为准。调试服务子任务以done、客户评价以customerAt为准；再次到访的签退看最新记录，签到历史保留。验收当前只有验收资料提交节点，仅state=complete时显示已完成。未保存内容与选中态不驱动完成状态。</p><p>release'+release.release_id+' finished @46af6e1；手机320/375/430宽及PC复用隔离验证通过，未代填生产全链验收。唯一依据为本地总基线'+version+'。</p></section>';
assert.ok(/<main[^>]*>/.test(html));if(!html.includes('id="task-node-status-20261216"'))html=html.replace(/(<main[^>]*>)/,'$1'+htmlSection);fs.writeFileSync(htmlFile,html);
const agents=workspace+'/AGENTS.md';let map=fs.readFileSync(agents,'utf8');if(!map.includes('.scratch/task-node-status/'))map=map.replace('### 需求侧资料', '**三类任务节点状态与施工排版**（2026-12-16）：release'+release.release_id+' finished @46af6e1。规格、隔离DOM验收与发布回读位于 `C:/Users/AZP-G0568/.codex/worktrees/ais-task-node-status/aiservice-src/.scratch/task-node-status/`；施工三列卡片，调试横滑保留，每节点已完成/未完成，验收仅正式提交完成。\n\n### 需求侧资料');fs.writeFileSync(agents,map);
console.log(JSON.stringify({baseline:version,oldMaintenanceRowsPreserved:oldRows.length,release:release.release_id,html:true,agents:true}));
