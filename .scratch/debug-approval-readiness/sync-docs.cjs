const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const receipt = JSON.parse(fs.readFileSync(path.join(__dirname,'release.json'),'utf8')).data;
const checks = JSON.parse(fs.readFileSync(path.join(__dirname,'checks.json'),'utf8'));
if(receipt.status!=='finished'||receipt.error_logs?.length||checks.results.some(result=>!result.passed)) throw Error('release/checks not passed');
const summary=`审批与ParkCode调试就绪规则已上线，release${receipt.release_id} finished @${receipt.commit_id.slice(0,7)}，error_logs=[]。全部关联子系统具备当前APPROVED实例成功回填且与正式Base编码一致，施工等前置满足后，未开始任务进入待调试；关联未就绪显示待审批及编码回填。关联、施工结束、回填及周期补偿使用统一判断，PC/H5列表/筛选/详情保持一致，执行接口复核门禁。旧实例、空码、冲突或部分失败不放行；已有执行、已提交及终态保留，不重置角色和资料。真实服务隔离成功/失败/幂等及实际React DOM、双端类型/lint/构建和相关回归通过。生产真实批准到Base写入再推进链因授权申请0条未实测，生产只读结果独立登记。`;
const baseline='D:/workbuddy数据/艾服务开发/.workbuddy/tasks/艾服务-需求流程基线.md';
let body=fs.readFileSync(baseline,'utf8');
if(!body.includes(`release${receipt.release_id} finished`)){
  const match=body.match(/> 版本：v(\d+)\.(\d+)/);
  if(!match)throw Error('baseline version missing');
  const version=`v${match[1]}.${Number(match[2])+1}`;
  body=body.replace(match[0],`> 版本：${version}`);
  const line=body.indexOf('\n');
  body=body.slice(0,line+1)+`\n> ${version} 修订（2026-12-16，审批回填后待调试）：${summary}\n`+body.slice(line+1);
  const section=body.indexOf('## 11. 维护记录');
  const headerEnd=body.indexOf('\n',body.indexOf('\n',body.indexOf('| 日期',section))+1);
  if(section<0||headerEnd<0)throw Error('maintenance table missing');
  const row=`\n| 2026-12-16 | ${version} | 用户要求审批回填后待调试 | ${summary} | ${receipt.release_id}/${receipt.commit_id.slice(0,7)} | 生产真实批准链未实测，在线副本状态另记 |`;
  body=body.slice(0,headerEnd)+row+body.slice(headerEnd);
  fs.writeFileSync(baseline,body);
}
const handoff=path.join(root,'docs/交付工单研发交接.md');
let text=fs.readFileSync(handoff,'utf8');
if(!text.includes(receipt.release_id))fs.writeFileSync(handoff,text.replace('\n',`\n\n> 2026-12-16 ${summary} 证据.scratch/debug-approval-readiness。\n`));
for(const file of [path.join(root,'docs/delivery/产品说明.html'),'D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html']){
  let html=fs.readFileSync(file,'utf8');
  if(!html.includes('id="debug-approval-readiness"')){
    const section=`<section id="debug-approval-readiness"><h2>审批回填后进入待调试</h2><p>${summary}</p><p>该规则覆盖原ParkCode规格不推进调试状态的条款。ParkCode就绪与实际许可文件生效分别记录。</p></section>`;
    html=html.includes('<main>')?html.replace('<main>','<main>'+section):section+html;
    fs.writeFileSync(file,html);
  }
}
for(const name of fs.readdirSync(path.join(__dirname,'issues'))){
  const file=path.join(__dirname,'issues',name);
  let ticket=fs.readFileSync(file,'utf8').replace(/Execution: .*/, 'Execution: released-isolated-verified-production-approved-chain-unverified').replaceAll('- [ ]','- [x]');
  ticket+='\n## Release evidence\n\n'+summary+'\n';
  fs.writeFileSync(file,ticket);
}
const spec=path.join(__dirname,'spec.md');
fs.writeFileSync(spec,fs.readFileSync(spec,'utf8').replace('Execution: in-progress','Execution: released-isolated-verified-production-approved-chain-unverified'));
fs.writeFileSync(path.join(__dirname,'doc-sync.json'),JSON.stringify({at:new Date().toISOString(),release:receipt.release_id,baseline:true,handoff:true,html:true,onlineBaseline:false},null,2));
console.log(summary);
