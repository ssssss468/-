const task=await useTaskSpace('requirement-field-visibility-20261216');
const page=task.page('p1');
const fs=await import('node:fs/promises');
const base='C:/Users/AZP-G0568/.codex/worktrees/ais-requirement-field-visibility/aiservice-src/.scratch/requirement-field-visibility';
await fs.mkdir(base+'/verify',{recursive:true});
let checks=0;
const assert=(condition,message)=>{checks++;if(!condition)throw Error(message);};
async function scenario(next) {
  await page.evaluate(next=>window.setScenario(next),next);
  await page.waitForFunction(value=>document.querySelector('main[data-scene]')?.getAttribute('data-scene')===JSON.stringify(value),next,{timeout:5000});
}
async function inspect(view) {
  return page.evaluate(view=>{
    const root=document.querySelector('[data-view="'+view+'"]');
    return {
      labels:Array.from(root.querySelectorAll('*')).filter(element=>element.children.length===0).map(element=>element.textContent.trim()),
      fields:Array.from(root.querySelectorAll('[data-detail-field]')).map(element=>element.getAttribute('data-detail-field')),
      text:root.textContent,
    };
  },view);
}
const construction=['预期施工开始时间','预期施工结束时间','施工清单','施工交底资料'];
const debugging=['调试交底资料'];
for (const view of ['pc','mobile']) {
  await page.cdp('Emulation.setDeviceMetricsOverride',{width:view==='pc'?1365:390,height:view==='pc'?900:844,deviceScaleFactor:1,mobile:false});
  for(const constructionValue of [true,false]) for(const debuggingValue of [true,false]) for(const residual of [true,false]) {
    const next={construction:constructionValue,debugging:debuggingValue,residual,view};
    await scenario(next);
    const result=await inspect(view==='pc'?'panel':'mobile');
    const showConstruction=constructionValue&&(view==='pc'||residual);
    const showDebugging=debuggingValue&&(view==='pc'||residual);
    for(const label of construction)assert(result.labels.includes(label)===showConstruction,view+' construction '+label);
    for(const label of debugging)assert(result.labels.includes(label)===showDebugging,view+' debugging '+label);
    assert(result.labels.includes('施工服务商')===showConstruction,view+' construction provider');
    for(const label of ['调试服务商','协助调试服务商'])assert(result.labels.includes(label)===showDebugging,view+' '+label);
    for(const label of ['施工要求','调试要求','验收要求','现场联系人'])assert(result.labels.includes(label),view+' retained '+label);
    if(view==='pc'){
      assert(result.labels.includes('服务商信息')===(constructionValue||debuggingValue),'empty provider card removed');
      const standalone=await inspect('standalone');
      for(const label of construction)assert(standalone.fields.includes(label)===constructionValue,'shared readonly '+label);
      assert(standalone.fields.includes('调试交底资料')===debuggingValue,'shared readonly debug');
    }
    if(!residual&&(constructionValue||debuggingValue)){
      if(view==='pc')assert(/未指定|待.*回填/.test(result.text),'PC applicable empty values remain');
      else assert([...construction,...debugging,'施工服务商','调试服务商','协助调试服务商'].every(label=>!result.labels.includes(label)),'mobile optional empty values remain hidden');
    }
    if(!constructionValue&&!debuggingValue&&residual){
      await page.screenshot({path:base+'/verify/'+view+'-neither-required.png',fullPage:true});
      const prior=result.labels;
      await page.reload();
      await page.waitForFunction(()=>typeof window.setScenario==='function',undefined,{timeout:5000});
      await page.waitForFunction(()=>!!document.querySelector('[data-detail-field="施工要求"]')||!!document.querySelector('[data-view="mobile"]'),undefined,{timeout:5000});
      const reopened=await inspect(view==='pc'?'panel':'mobile');
      assert(JSON.stringify(reopened.labels)===JSON.stringify(prior),view+' reopen retains hidden fields');
    }
  }
  await scenario({construction:null,debugging:null,residual:true,view});
  const unknown=await inspect(view==='pc'?'panel':'mobile');
  for(const label of [...construction,...debugging,'施工服务商','调试服务商','协助调试服务商'])assert(unknown.labels.includes(label),view+' unknown retains '+label);
  await scenario({construction:true,debugging:true,residual:false,view});
  await page.screenshot({path:base+'/verify/'+view+'-both-required-empty.png',fullPage:true});
}
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
await scenario({construction:false,debugging:true,residual:true,view:'mobile'});
await page.screenshot({path:base+'/verify/mobile-debug-only.png',fullPage:true});
const source=JSON.parse(await fs.readFile(base+'/browser/source.json','utf8'));
const result={checks,result:'PASS',browser:'ego-browser',mode:'DOM evaluate/CDP only',taskSpace:'requirement-field-visibility-20261216',page:'p1',viewportWidths:[1365,390],productionWrites:0,systemInput:false,source};
await fs.writeFile(base+'/browser-verification.json',JSON.stringify(result,null,2)+'\n');
console.log(result);
console.log(await page.snapshot());
