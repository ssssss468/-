import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/ais-customer-rating-qr/aiservice-src/.scratch/customer-evaluation-qr';
const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
const results=[];
const click=async text=>page.evaluate(text=>{const b=[...document.querySelectorAll('button')].find(n=>n.textContent.includes(text)||n.getAttribute('aria-label')?.includes(text));if(!b)throw Error('missing '+text);b.click();},text);
for(const scene of ['construction','debugging']){
 for(const state of ['pending','complete','readonly']){
  await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await page.goto(`http://127.0.0.1:5299?scene=${scene}${state==='pending'?'':'&'+state}`);
  await page.waitForFunction(()=>!!document.querySelector('nav button'));
  await click('客户评价');
  await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
  const image=await page.evaluate(()=>{const n=document.querySelector('img[alt$="客户评价二维码"]'),r=n.getBoundingClientRect();return {src:n.src,width:r.width,left:r.left,right:r.right,viewport:innerWidth,beforeHistory:!document.querySelector('[aria-label="施工暂存历史"]')||!!(n.compareDocumentPosition(document.querySelector('[aria-label="施工暂存历史"]'))&Node.DOCUMENT_POSITION_FOLLOWING)};});
  assert(image.src.startsWith('data:image/png;base64,'));assert(image.right<=image.viewport);assert(image.left>=0);assert(image.beforeHistory);
  await click('复制二维码');await page.waitForFunction(()=>document.body.textContent.includes('二维码已复制'));
  const copy=await page.evaluate(()=>window.clipboardWrites.at(-1));assert.equal(copy.type,'image/png');assert(copy.size>100);assert.deepEqual(copy.signature,[137,80,78,71,13,10,26,10]);
  assert.equal(await page.evaluate(()=>window.posts.length),0);
  results.push({scene,state,width:390,copy,image:{...image,src:undefined}});
  if(state==='pending'){
   await page.evaluate(()=>document.querySelector('img[alt$="客户评价二维码"]').scrollIntoView({block:'center'}));
   await page.screenshot({path:dir+'/'+scene+'-390.png'});
   for(const width of [320,1440]){
    await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
    const r=await page.evaluate(()=>{const n=document.querySelector('img[alt$="客户评价二维码"]').getBoundingClientRect();return {left:n.left,right:n.right,width:n.width,viewport:innerWidth};});
    assert(r.left>=0&&r.right<=r.viewport);results.push({scene,state,width,layout:r});
   }
  }
 }
 for(const failure of ['denied','unsupported']){
  await page.goto(`http://127.0.0.1:5299?scene=${scene}&${failure}`);await page.waitForFunction(()=>!!document.querySelector('nav button'));
  await click('客户评价');await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
  await click('复制二维码');await page.waitForFunction(()=>document.body.textContent.includes('当前浏览器未能复制图片'));
  assert(await page.evaluate(()=>document.querySelector('a[download$=".png"]').href.startsWith('data:image/png;base64,')));
  results.push({scene,failure,fallback:true});
 }
 await page.goto(`http://127.0.0.1:5299?scene=${scene}&missing`);await page.waitForFunction(()=>!!document.querySelector('nav button'));
 await click('客户评价');
 if(scene==='construction'){
  await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
  assert.equal(await page.evaluate(()=>window.posts.length),1);assert.equal(await page.evaluate(()=>window.posts[0].action),'qr');
 }else {assert.equal(await page.evaluate(()=>!!document.querySelector('img[alt$="客户评价二维码"]')),false);assert(await page.evaluate(()=>document.body.textContent.includes('提交回单后，生成客户评价二维码')));}
 results.push({scene,missing:true,handled:true});
}
await fs.writeFile(dir+'/browser-results.json',JSON.stringify(results,null,2));console.log(results);
