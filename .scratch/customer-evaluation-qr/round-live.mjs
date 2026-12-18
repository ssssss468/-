import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const dir='C:/Users/AZP-G0568/.codex/worktrees/customer-evaluation-qr-visible/.scratch/customer-evaluation-qr';
const task=await createTaskSpace('customer-evaluation-qr-live-20261218'),page=task.page('p1');
const results=[];
const click=async text=>page.evaluate(text=>{const button=[...document.querySelectorAll('button')].find(item=>item.textContent.includes(text)||item.getAttribute('aria-label')?.includes(text));if(!button)throw Error('missing '+text);button.click();},text);
for(const scene of ['construction','debugging']){
  for(const state of ['pending','complete','readonly']){
    await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await page.goto(`http://127.0.0.1:5299?scene=${scene}${state==='pending'?'':'&'+state}`);
    await page.waitForFunction(()=>!!document.querySelector('nav button'));
    await click('客户评价');
    await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
    const image=await page.evaluate(()=>{const item=document.querySelector('img[alt$="客户评价二维码"]'),rect=item.getBoundingClientRect();const history=document.querySelector('[aria-label="施工暂存历史"]');return {alt:item.alt,width:rect.width,left:rect.left,right:rect.right,viewport:innerWidth,beforeHistory:!history||!!(item.compareDocumentPosition(history)&Node.DOCUMENT_POSITION_FOLLOWING),copyButton:[...document.querySelectorAll('button')].some(button=>button.textContent.includes('复制二维码'))};});
    assert(image.copyButton);assert(image.right<=image.viewport);assert(image.left>=0);assert(image.beforeHistory);
    await click('复制二维码');
    await page.waitForFunction(()=>document.body.textContent.includes('二维码已复制'));
    const copy=await page.evaluate(()=>window.clipboardWrites.at(-1));
    assert.equal(copy.type,'image/png');assert(copy.size>100);assert.deepEqual(copy.signature,[137,80,78,71,13,10,26,10]);
    assert.equal(await page.evaluate(()=>window.posts.length),0);
    results.push({scene,state,width:390,image,copy});
    if(state==='pending'){
      await page.evaluate(()=>document.querySelector('img[alt$="客户评价二维码"]').scrollIntoView({block:'center'}));
      await page.screenshot({path:dir+'/'+scene+'-current-390.png'});
      for(const width of [320,1440]){
        await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<768});
        const layout=await page.evaluate(()=>{const item=document.querySelector('img[alt$="客户评价二维码"]'),rect=item.getBoundingClientRect();return {left:rect.left,right:rect.right,width:rect.width,viewport:innerWidth,copyButton:[...document.querySelectorAll('button')].some(button=>button.textContent.includes('复制二维码'))};});
        assert(layout.copyButton&&layout.left>=0&&layout.right<=layout.viewport);
        results.push({scene,state,width,layout});
      }
    }
  }
  for(const failure of ['denied','unsupported']){
    await page.goto(`http://127.0.0.1:5299?scene=${scene}&${failure}`);
    await page.waitForFunction(()=>!!document.querySelector('nav button'));
    await click('客户评价');
    await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
    await click('复制二维码');
    await page.waitForFunction(()=>document.body.textContent.includes('当前浏览器未能复制图片'));
    assert(await page.evaluate(()=>document.querySelector('a[download$=".png"]').href.startsWith('data:image/png;base64,')));
    results.push({scene,failure,fallback:true});
  }
  await page.goto(`http://127.0.0.1:5299?scene=${scene}&missing`);
  await page.waitForFunction(()=>!!document.querySelector('nav button'));
  await click('客户评价');
  if(scene==='construction'){
    await page.waitForFunction(()=>!!document.querySelector('img[alt$="客户评价二维码"]')?.naturalWidth);
    assert.equal(await page.evaluate(()=>window.posts.length),1);
    assert.equal(await page.evaluate(()=>window.posts[0].action),'qr');
  } else {
    assert.equal(await page.evaluate(()=>!!document.querySelector('img[alt$="客户评价二维码"]')),false);
    assert(await page.evaluate(()=>document.body.textContent.includes('提交回单后，生成客户评价二维码')));
  }
  results.push({scene,missing:true,handled:true});
}
await fs.writeFile(dir+'/browser-current-results.json',JSON.stringify(results,null,2));
console.log(results);

