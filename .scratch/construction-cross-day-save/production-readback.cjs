const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(cookie=>cookie.name+'='+cookie.value).join('; '),
  'x-suda-csrf-token':cookies.find(cookie=>cookie.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
async function get(url){const response=await fetch(new URL(url,base),{headers,redirect:'manual',signal:AbortSignal.timeout(25000)});
  assert.equal(response.status,200,new URL(url,base).pathname);return response;}
(async()=>{
  const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
  assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);
  const payload=await(await get(base+'/api/delivery-migrated/mobile-work')).json();
  const items=Array.isArray(payload)?payload:payload.items;assert(Array.isArray(items));
  const row=items.find(row=>row.ticketNo==='SC-202612-063')||items.find(row=>row.tasks?.some(task=>task.id==='construction'));
  assert(row,'无可读取的本人施工任务');
  const doc=await(await get(base+'/api/delivery-migrated/construction/tickets/'+row.id)).json();
  assert(Array.isArray(doc.state.draftSaves),'生产未返回新暂存历史字段');
  const page=base+'/delivery/m/work/'+row.id+'?category=construction&task=construction';
  const html=await(await get(page)).text();
  const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(match=>match[1]).filter(url=>url.includes('/client/assets/')&&!url.includes('polyfills'));
  assert(scripts.some(url=>url.includes('/'+release.commit_id+'/')),'页面资源不是本次发布提交');
  let historyMarker=false,continueMarker=false;
  for(const url of scripts){const source=await(await get(url)).text();historyMarker ||= source.includes('施工暂存历史');continueMarker ||= source.includes('暂存后可次日继续填写');}
  assert(historyMarker&&continueMarker,'生产包缺少新展示');
  const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,ticketNo:row.ticketNo,ticketId:row.id,
    page,status:200,hasDraftSaves:true,savedCount:doc.state.draftSaves.length,
    legacyRecordCount:doc.state.draft.hiddenRecords.length,legacyProgressCount:doc.state.progress.length,
    hasSignIn:!!doc.state.signIn,submitted:!!doc.state.submittedAt,historyMarker,continueMarker,scripts,businessWrites:0};
  fs.writeFileSync(__dirname+'/production-after.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
