const fs=require('node:fs');const root='D:/workbuddy数据/艾服务开发',dir=__dirname;
const release=JSON.parse(fs.readFileSync(dir+'/release.json','utf8')).data;const proof=JSON.parse(fs.readFileSync(dir+'/production-dom.json','utf8'));
if(release.status!=='finished'||!proof.passed||!proof.assets.some(s=>s.includes(release.commit_id)))throw Error('发布或生产核验未完成');
const info='release'+release.release_id+' finished @'+release.commit_id.slice(0,7)+'，error_logs=[]';
const rule='施工所有可编辑步骤只保留底部一组“暂存/提交”，移除影像步骤内重复暂存和前往下一影像按钮，使用顶部节点切换。上传、移除、定位签到、预约确认及异常读取最新记录仍保留。暂存保存整份草稿和逐次历史，不推进流程或审核；提交统一校验全部前置与资料，缺项弹窗保留内容并定位补齐，齐全才正式提交。上传/保存处理中禁用两个主按钮并防连点；只读和已提交隐藏。PC/H5/审核复用共用组件，保留并发“资料齐全即时更新节点状态”，不将视觉完成与正式提交混淆。';
let state=fs.existsSync(dir+'/doc-sync.json')?JSON.parse(fs.readFileSync(dir+'/doc-sync.json','utf8')):null;
const path=root+'/.workbuddy/tasks/艾服务-需求流程基线.md';let b=fs.readFileSync(path,'utf8');
if(!state){state={version:'v3.'+(Math.max(...[...b.matchAll(/v3\.(\d+)/g)].map(m=>+m[1]))+1)};}
if(!b.includes('施工统一全局按钮（construction-global-actions）')){
 const oldRows=b.split('\n').filter(l=>l.startsWith('| 2026-'));
 b=b.replace(/^> 版本：v3\.\d+/m,'> 版本：'+state.version);
 b=b.replace(/(^> 版本：[^\n]*\n)/m,'$1> '+state.version+' 修订（2026-12-16，施工统一全局按钮（construction-global-actions））：'+rule+' '+info+'。20项真实组件/施工服务HTTP及生产064五步骤按钮只读核对通过，无生产业务写入。\n');
 const old='预约和签到仍隐藏无关的资料暂存栏；各办理节点底部提供任务提交入口，未填完点击后提示缺项。施工影像与随工记录可暂存，完工步骤展示缺项入口，保留原提交校验。';
 b=b.replace(old,rule+' 调试预约和签到仍隐藏无关的资料暂存栏。');
 b=b.replace(/(### 4\.3 服务商与施工[^\n]*\n)/,'$1\n- '+rule+' '+info+'；规格与两票见 `.scratch/construction-global-actions/`。\n');
 const row='| 2026-12-16 | '+state.version+' | 用户截图确认施工只需底部两个全局按钮，各步骤无需重复操作 | '+rule+' | '+info+'，保留aee6695节点即时状态及389fff5身份修复 | 20项真实React+施工服务HTTP断言、双端类型/lint/Stylelint/Nest185/Vite6397及施工/任务/节点/来源回归通过；生产064五步骤各只有一组底部按钮，390无溢出、revision3未变。063目前未分配本人施工任务，未扩大权限；未代填生产施工提交或审核，在线副本未同步 |\n\n';
 b=b.replace('后续每次更新须补：',row+'后续每次更新须补：');for(const line of oldRows)if(!b.includes(line))throw Error('历史记录丢失');fs.writeFileSync(path,b);
}
const htmlPath='D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html';let html=fs.readFileSync(htmlPath,'utf8');if(!html.includes('id="construction-global-actions"')){const section='<section id="construction-global-actions"><h2>2026-12-16 施工底部统一暂存与提交</h2><p>'+rule+'</p><p>'+info+'。20项隔离页面操作及生产064五步骤只读核验通过，生产未代填完工或提交审核。</p></section>';html=html.replace('<main>','<main>'+section);fs.writeFileSync(htmlPath,html);}
const idx=root+'/AGENTS.md';let a=fs.readFileSync(idx,'utf8');if(!a.includes('| `.scratch/construction-global-actions/` |')){a=a.replace('| `docs/delivery/` |','| `.scratch/construction-global-actions/` | **施工底部统一暂存/提交已上线**：'+info+'。五个适用步骤仅一组主按钮；顶部节点切换，字段及异常恢复保留。20项真实组件/服务HTTP及生产064五步骤只读核对通过，revision3未变。规格/两票/结果在 `C:/Users/AZP-G0568/.codex/worktrees/ais-construction-global-actions/aiservice-src/.scratch/construction-global-actions/`。生产正式提交/审核未本轮实测。 |\n| `docs/delivery/` |');fs.writeFileSync(idx,a);}
if(!state.done)fs.appendFileSync(root+'/.workbuddy/memory/2026-12-16.md','\n- '+state.version+' '+info+'：施工步骤统一底部暂存/提交，删除重复操作/下一步，保留字段和恢复。20项隔离DOM+真实施工服务及生产064五步骤按钮核对，revision3未改。063本人暂无施工任务，沿用已有064不建新数据。证据见ais-construction-global-actions树。\n');
state={...state,done:true,release:release.release_id,commit:release.commit_id,baseline:true,html:true,index:true,onlineSynced:false};fs.writeFileSync(dir+'/doc-sync.json',JSON.stringify(state,null,2)+'\n');console.log(JSON.stringify(state));
