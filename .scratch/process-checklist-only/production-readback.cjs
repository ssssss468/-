const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(cookie=>cookie.name+'='+cookie.value).join('; '),
  'x-suda-csrf-token':cookies.find(cookie=>cookie.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
async function get(path){const response=await fetch(new URL(path,base),{headers,redirect:'manual',signal:AbortSignal.timeout(25000)});
  assert.equal(response.status,200,path);return response;}
(async()=>{
  const payload=await(await get('/app/app_17jva2s4uvj/api/delivery-migrated/mobile-work')).json();
  const items=Array.isArray(payload)?payload:payload.items;
  assert(Array.isArray(items),'任务列表结构不匹配');
  const row=items.find(row=>row.ticketNo==='SC-202612-063')||items.find(row=>row.tasks?.some(task=>task.id==='construction'));
  assert(row,'本人没有可读取的施工工单');
  const doc=await(await get('/app/app_17jva2s4uvj/api/delivery-migrated/construction/tickets/'+row.id)).json();
  const page='/app/app_17jva2s4uvj/delivery/m/work/'+row.id+'?category=construction&task=construction';
  const html=await(await get(page)).text();
  const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(match=>match[1]).filter(url=>url.includes('/client/assets/')&&!url.includes('polyfills'));
  const result={at:new Date().toISOString(),ticketId:row.id,ticketNo:row.ticketNo,page,status:200,
    requirementsReady:doc.requirementsReady,budgetError:doc.budgetError??null,
    processItems:doc.requirements.filter(rule=>rule.stage==='process').length,
    legacyRecordCount:doc.state.draft.hiddenRecords.length,legacyProgressCount:doc.state.progress.length,
    scripts,businessWrites:0};
  if(process.argv.includes('--after')){
    const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
    assert(scripts.some(url=>url.includes('/'+release.commit_id+'/')),'未读到发布资源');
  }
  fs.writeFileSync(__dirname+'/'+(process.argv.includes('--after')?'production-after':'production-before')+'.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
