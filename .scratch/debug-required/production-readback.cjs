const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),
  'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
async function get(path){const response=await fetch(base+path,{headers,redirect:'manual',signal:AbortSignal.timeout(25000)});
  assert.equal(response.status,200,path);return response;}
(async()=>{
  const context=await(await get('/api/delivery-migrated/delivery/contracts/26376951-fa6b-4b87-9210-07bf5919d946/create-context')).json();
  const execution=await(await get('/api/delivery-migrated/debugging/tickets/88de5e08-5e27-4576-83a2-360beed46142')).json();
  const html=await(await get('/delivery/m/work/88de5e08-5e27-4576-83a2-360beed46142?category=debugging&task=debugging')).text();
  const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(m=>m[1]).filter(v=>v.includes('/client/assets/')&&!v.includes('/polyfills'));
  const assets=[];
  for(const script of scripts){
    const response=await fetch(new URL(script,base),{headers,signal:AbortSignal.timeout(25000)});
    assert.equal(response.status,200);
    assets.push({script,body:await response.text()});
  }
  const body=assets.map(asset=>asset.body).join('\n'),script=scripts;
  const result={at:new Date().toISOString(),contractContextStatus:200,contractNo:context.contractNo,
    debugMode:context.debugMode,rawErpDebuggingValue:context.source?.erpSource?.debuggingValue,
    acceptanceRequirement:context.source?.acceptanceRequirement,executionStatus:200,
    execution:{currentNode:execution.currentNode,status:execution.status,canEdit:execution.canEdit,
      debugMode:execution.fields?.debugMode,visits:execution.state?.visits?.length},
    script,containsUnifiedRequired:body.includes('需调试'),containsLegacyRemoteLabel:body.includes('线上调试'),
    containsLegacyOnsiteLabel:body.includes('线下调试'),containsGlobalSubmit:body.includes('提交调试回单'),
    containsPreservedRevisit:body.includes('再次到访需重新定位签到。'),businessWrites:0};
  if(process.argv.includes('--after')){
    assert.equal(result.containsLegacyRemoteLabel,false);
    assert.equal(result.containsLegacyOnsiteLabel,false);
    assert.equal(context.debugMode,'onsite');
    assert(result.containsGlobalSubmit&&result.containsPreservedRevisit);
  }
  fs.writeFileSync(__dirname+'/'+(process.argv.includes('--after')?'production-after':'production-before')+'.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
