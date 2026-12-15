const fs=require('node:fs')
const baseline='D:/workbuddy数据/艾服务开发/.workbuddy/tasks/艾服务-需求流程基线.md'
const htmlFile='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html'
const release='7719580729965120714'
const commit='16cafdc'
let text=fs.readFileSync(baseline,'utf8')
if(text.includes('调试手机办理路径与节点反馈（2026-12-16'))throw Error('Baseline already synchronized')
const numbers=[...text.matchAll(/v3\.(\d+)/g)].map(match=>Number(match[1]))
const version='v3.'+(Math.max(...numbers)+1)
const header=/^> 版本：v3\.\d+，2026-12-16/m
if(!header.test(text))throw Error('Unexpected baseline header')
text=text.replace(header,'> 版本：'+version+'，2026-12-16')
const lead=`> ${version} 修订（2026-12-16，调试手机办理路径）：提前可见任务正确提示施工前置，现场签到与再次到访、任务回单及签退回程状态对齐，关联面板重复展示修复。release ${release} finished @${commit}。隔离手机全路径通过，生产030只读回读通过，完整生产双角色办理仍待验证。\n`
text=text.replace(/(> 版本：v3\.\d+，2026-12-16[^\n]*\n)/,'$1'+lead)
const section=`#### 4.3.1.2 调试手机办理路径与节点反馈（2026-12-16，${version}）

- 施工阶段调试任务仍提前可见，任务列表和执行页明确显示“待施工完成后办理”。调试命令保持原服务端节点限制，施工阶段只读。进入调试节点后刷新显示真实状态及可用操作，协助调试仍只读。
- 现场签到页列出预约、正式子系统关联、出发和拍照签到四项准备状态，并提供当前可操作入口。档案缺项指向维护人员。签到自动记时，提交回单前可更正并保留原始记录与修改历史。暂存签退后再次到访重新出发、拍照签到，两次记录独立。
- 现场核查、设备调试、客户培训分别保存及完成。三项完成后提交回单，客户扫码评价按既有二维码流程。暂存签退只结束本次到访，回程打卡为独立进度项，回单后办理。远程调试不显示现场步骤。
- 子系统关联勾选或保存后保持一份面板。release ${release} finished @${commit}，错误日志为空，保留同期 ${'0eea8b2'} 施工上传和预算修复。隔离手机浏览器实际点击填写、上传、刷新回读完整模拟流程及45项服务层断言通过。生产030只读 GET 显示施工节点且调试不可编辑，完整生产调试、扫码与审核尚未实测。

`
const anchor='#### 4.3.2 施工清单与影像'
if(!text.includes(anchor))throw Error('Missing section anchor')
text=text.replace(anchor,section+anchor)
const row=`| 2026-12-16 | ${version} | 用户要求自主派单开发并模拟点击填写调试全部节点，失败自行补规格与工单修复 | 四票完成。施工阶段调试可见但只读原因、现场签到准备与再次到访、三任务及回单、暂存签退和回程打卡分离、关联面板重复修复 | release ${release} finished @${commit}，error_logs=[]，集成保留线上0eea8b2及远端4bf1a73 | 隔离手机DOM全路径两次到访、到场更正、三任务、二维码客户结果模拟及回程通过，45项服务层断言、双端类型、Oxlint和构建通过。生产030只读回读正确，真实生产附件、客户扫码、审核和完整双角色流转未实测 |`
const tail='后续每次更新须补：'
if(!text.includes(tail))throw Error('Missing maintenance anchor')
text=text.replace(tail,row+'\n\n'+tail)

let html=fs.readFileSync(htmlFile,'utf8')
if(html.includes('id="debugging-mobile-journey-20261216"'))throw Error('HTML already synchronized')
const insert=`<section id="debugging-mobile-journey-20261216" data-group="移动执行" data-endpoint="H5端"><h2>2026-12-16 · 调试手机办理路径</h2><p>施工阶段提前收到的调试任务显示“待施工完成后办理”，执行页解释当前只读原因。流转到调试后，现场签到显示预约、关联子系统、出发和拍照签到的进度及当前操作。缺少正式档案资料时给出维护提示。</p><p>到场时间按服务器自动记录，提交回单前更正会保留原始记录、照片和修改历史。暂存签退后再次到访需重新出发与拍照签到。现场核查、设备调试、客户培训逐项保存并完成后提交回单，客户扫码评价沿用二维码。</p><p>暂存签退和回程打卡分别显示，前者结束本次到访，后者在回单后办理。关联子系统选择及保存后只保留一份面板。远程调试不显示现场签到、出发与签退。</p><p>release ${release} finished @${commit}，错误日志为空。隔离手机模拟点击填写全部节点及服务层断言通过。生产030只读回读为待施工、调试不可编辑，生产真实调试人上传、客户扫码和审核尚未完成双角色验收。</p></section>`
const main='<main>'
if(!html.includes(main))throw Error('Missing HTML main')
html=html.replace(main,main+insert)
const nav='<nav>'
if(!html.includes(nav))throw Error('Missing HTML navigation')
html=html.replace(nav,nav+'<a href="#debugging-mobile-journey-20261216">H5端 · 调试手机办理路径</a>')
fs.writeFileSync(baseline,text,'utf8')
fs.writeFileSync(htmlFile,html,'utf8')
console.log(JSON.stringify({version,release,baselineSection:text.includes(section),htmlSection:html.includes(insert),htmlSections:(html.match(/<section\b/g)||[]).length,htmlClosings:(html.match(/<\/section>/g)||[]).length}))
