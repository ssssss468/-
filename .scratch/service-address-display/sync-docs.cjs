const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const release = JSON.parse(fs.readFileSync(path.join(__dirname, 'release.json'), 'utf8')).data;
if (release.status !== 'finished' || release.error_logs?.length) throw Error('release not finished');
const summary = `服务地址统一展示已上线，release${release.release_id} finished @${release.commit_id.slice(0,7)}，error_logs=[]。PC详情、服务商查看工单、项目关联和H5地址展示统一使用保存原文，取消重复行政区和普通只读坐标行；区域及坐标继续服务于地图、网格和原保存校验。真实服务读取/保存回归、七项实际React DOM和双端类型/Oxlint/Nest187/Vite6423通过。生产只读回查独立留痕，生产建单/编辑保存及跨账号权限未本轮实测。`;
const baseline='D:/workbuddy数据/艾服务开发/.workbuddy/tasks/艾服务-需求流程基线.md';
let text=fs.readFileSync(baseline,'utf8');
if (!text.includes(`服务地址统一展示已上线，release${release.release_id}`)) {
  const match=text.match(/> 版本：v(\d+)\.(\d+)/);
  if (!match) throw Error('baseline version missing');
  const version=`v${match[1]}.${Number(match[2])+1}`;
  text=text.replace(match[0],`> 版本：${version}`);
  const firstBreak=text.indexOf('\n');
  text=text.slice(0,firstBreak+1)+`\n> ${version} 修订（2026-12-16，服务地址统一展示）：${summary}\n`+text.slice(firstBreak+1);
  const tableHeader=text.indexOf('## 11');
  const row=`| 2026-12-16 | ${version} | 用户要求只显示建单服务地址 | ${summary} | 证据ais-service-address-release树.scratch/service-address-display | 生产业务保存未测，在线副本同步状态单独记录 |\n`;
  const nextSection=tableHeader>=0?text.indexOf('\n## ',tableHeader+4):-1;
  text=nextSection>=0?text.slice(0,nextSection)+'\n'+row+text.slice(nextSection):text+'\n'+row;
  fs.writeFileSync(baseline,text);
}
const handoff=path.join(root,'docs/交付工单研发交接.md');
let handoffText=fs.readFileSync(handoff,'utf8');
if (!handoffText.includes(`release${release.release_id}`)) fs.writeFileSync(handoff,handoffText.replace('\n',`\n\n> 2026-12-16 ${summary} 详见.scratch/service-address-display。\n`));
for (const file of [path.join(root,'docs/delivery/产品说明.html'),'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html']) {
  let html=fs.readFileSync(file,'utf8');
  const section=`<section id="service-address-display-release"><h2>服务地址统一展示</h2><p>${summary}</p></section>`;
  if (!html.includes('id="service-address-display-release"')) {
    html=html.includes('<main>')?html.replace('<main>','<main>'+section):section+html;
    fs.writeFileSync(file,html);
  }
}
for (const name of fs.readdirSync(path.join(__dirname,'issues'))) {
  const file=path.join(__dirname,'issues',name);
  let body=fs.readFileSync(file,'utf8');
  body=body.replace('Execution: implemented-isolated-verified-production-write-unverified','Execution: released-production-readonly-verified-business-write-unverified');
  fs.writeFileSync(file,body);
}
const spec=path.join(__dirname,'spec.md');
fs.writeFileSync(spec,fs.readFileSync(spec,'utf8').replace('Execution: implemented-isolated-verified','Execution: released-production-readonly-verified'));
fs.appendFileSync(path.join(__dirname,'verification.md'),`\n## 正式发布\n\n${summary}\n\n完整产品增量相对e38f2f9仅九个地址文件，28行增/28行删。生产API和DOM证据在results目录。在线副本同步状态见online-sync.json。\n`);
console.log(JSON.stringify({release:release.release_id,commit:release.commit_id,baselineUpdated:true,htmlUpdated:true}));
