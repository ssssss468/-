const fs=await import('node:fs/promises');
const {fileURLToPath}=await import('node:url');
const dir=fileURLToPath(new URL('.',import.meta.url));
const {origin}=JSON.parse(await fs.readFile(dir+'/origin.json','utf8'));
const spaces=await listTaskSpaces();
const existing=spaces.find(space=>space.name==='ais-release-readiness-20261216');
const task=existing?await useTaskSpace('ais-release-readiness-20261216'):await createTaskSpace('ais-release-readiness-20261216');
const page=task.page('p1');
const results=[];
async function test(name,action) {
  try {await action();results.push({name,passed:true});}
  catch(error){results.push({name,passed:false,error:String(error)});}
}
async function reset(mode='normal'){await fetch(origin+'/qa/reset?mode='+mode);}
async function go(path){await page.goto(origin+path);}
async function wait(fn){await page.waitForFunction(fn,undefined,{timeout:7000});}
async function snapshot(){return await page.evaluate(()=>({text:document.body.innerText,url:location.href}));}
const id='11111111-1111-4111-8111-111111111111';
await test('category opens debugging and task URL survives group switch',async()=>{
  await reset();await go('/delivery/m/work/'+id+'?category=debugging');
  await wait(()=>document.querySelector('[role=tab][aria-selected=true]'));
  const first=await page.evaluate(()=>document.querySelector('[role=tab][aria-selected=true]')?.textContent);
  if(first!=='调试任务')throw Error('category selected '+first);
  await page.evaluate(()=>[...document.querySelectorAll('[role=tab]')].find(node=>node.textContent==='施工任务').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0})));
  await wait(()=>new URLSearchParams(location.search).get('task')==='construction');
});
await test('filtered list points to same debugging task',async()=>{
  await reset();await go('/delivery/m?type=debugging');
  await wait(()=>[...document.querySelectorAll('a')].some(node=>node.textContent==='查看任务'));
  const href=await page.evaluate(()=>[...document.querySelectorAll('a')].find(node=>node.textContent==='查看任务').href);
  if(new URL(href).searchParams.get('task')!=='debugging')throw Error('link '+href);
});
await test('query-only navigation and unavailable task feedback',async()=>{
  await reset();await go('/delivery/m/work/'+id+'?task=construction');
  await wait(()=>document.querySelector('[role=tab]'));
  await page.evaluate(()=>window.qaNavigate(location.pathname+'?task=debugging&category=debugging'));
  await wait(()=>document.querySelector('[role=tab][aria-selected=true]')?.textContent==='调试任务');
  await page.evaluate(()=>window.qaNavigate(location.pathname+'?task=not-assigned'));
  await wait(()=>document.body.innerText.includes('指定的任务'));
});
await test('default task, explicit task priority and invalid category remain bounded to visible tasks',async()=>{
  await reset();await go('/delivery/m/work/'+id);
  await wait(()=>new URLSearchParams(location.search).get('task')==='construction');
  await page.evaluate(()=>window.qaNavigate(location.pathname+'?task=debugging&category=construction'));
  await wait(()=>document.querySelector('[role=tab][aria-selected=true]')?.textContent==='调试任务');
  await page.evaluate(()=>window.qaNavigate(location.pathname+'?category=unknown'));
  await wait(()=>document.body.innerText.includes('指定的任务'));
});
await test('legacy delivery redirects preserving task context',async()=>{
  await reset();await go('/delivery/m/tickets/'+id+'?category=debugging&task=debugging');
  await wait(()=>location.pathname.includes('/m/work/'));
  const state=await snapshot();
  if(new URL(state.url).searchParams.get('task')!=='debugging')throw Error('lost query '+state.url);
});
await test('legacy delivery permission failure shows retry without old execution',async()=>{
  await reset('denied');await go('/delivery/m/tickets/'+id);
  await wait(()=>document.body.innerText.includes('重新加载')||document.body.innerText.includes('工单详情'));
  const state=await snapshot();
  if(!state.text.includes('重新加载')||state.text.includes('执行资料边界'))throw Error(state.text);
});
await test('legacy aftersales remains accessible',async()=>{
  await reset('aftersales');await go('/delivery/m/tickets/'+id);
  await wait(()=>document.body.innerText.includes('隔离核查工单')||document.body.innerText.includes('重新加载'));
  const state=await snapshot();if(state.text.includes('重新加载')||state.url.includes('/m/work/'))throw Error(JSON.stringify(state));
});
await test('acceptance dirty note survives remote revision refresh',async()=>{
  await reset();await go('/acceptance');
  await wait(()=>document.querySelector('textarea'));
  await page.evaluate(()=>{
    const input=document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'本地未保存备注');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await fetch(origin+'/qa/bump');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>document.querySelector('textarea')?.value==='本地未保存备注'&&document.body.innerText.includes('已更新'));
});
await test('acceptance task leave requires explicit discard',async()=>{
  await reset();await go('/delivery/m/work/'+id+'?category=acceptance&task=acceptance');
  await wait(()=>document.querySelector('textarea'));
  await page.evaluate(()=>{
    const input=document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'离开保护备注');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await page.evaluate(()=>[...document.querySelectorAll('[role=tab]')].find(node=>node.textContent==='调试任务').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0})));
  await wait(()=>document.body.innerText.includes('离开当前任务？'));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='继续填写').click());
  await wait(()=>!document.querySelector('[role=dialog]'));
  if(await page.evaluate(()=>document.querySelector('textarea').value)!=='离开保护备注')throw Error('continue lost note');
  await page.evaluate(()=>[...document.querySelectorAll('a')].find(node=>node.textContent.includes('返回我的工单')).click());
  await wait(()=>document.body.innerText.includes('离开当前任务？'));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='放弃修改').click());
  await wait(()=>location.pathname==='/delivery/m');
});
await test('upload busy prevents switching acceptance task',async()=>{
  await reset();await go('/delivery/m/work/'+id+'?category=acceptance&task=acceptance');
  await wait(()=>document.querySelector('input[type=file]'));
  await page.evaluate(()=>{
    const input=document.querySelector('input[type=file]'),data=new DataTransfer();
    data.items.add(new File(['isolated'],'slow.txt',{type:'text/plain'}));
    input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await wait(()=>document.querySelector('input[type=file]').disabled);
  await page.evaluate(()=>[...document.querySelectorAll('[role=tab]')].find(node=>node.textContent==='调试任务').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0})));
  await wait(()=>document.body.innerText.includes('正在处理'));
  if(await page.evaluate(()=>new URLSearchParams(location.search).get('task'))!=='acceptance')throw Error('left while busy');
  await wait(()=>document.body.innerText.includes('slow.txt')&&!document.querySelector('input[type=file]').disabled);
});
await test('partial upload preserves first success and can save without reupload',async()=>{
  await reset();await go('/acceptance');await wait(()=>document.querySelector('input[type=file]'));
  await page.evaluate(()=>{
    const input=document.querySelector('input[type=file]'),data=new DataTransfer();
    for(const name of ['good.txt','bad.txt'])data.items.add(new File(['isolated'],name,{type:'text/plain'}));
    input.files=data.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await wait(()=>document.body.innerText.includes('上传失败'));
  const state=await snapshot();if(!state.text.includes('good.txt'))throw Error(state.text);
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存').click());
  await wait(()=>document.body.innerText.includes('暂存成功'));
  const saved=await(await fetch(origin+'/qa/state')).json();
  if(saved.row.deliveryFields.acceptanceFiles.length!==1||saved.uploads.length!==1)throw Error(JSON.stringify(saved));
});
await test('acceptance 409 retains local fields and offers explicit recovery',async()=>{
  await reset();await go('/acceptance');await wait(()=>document.querySelector('textarea'));
  await page.evaluate(()=>{
    const input=document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'409冲突保留');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await fetch(origin+'/qa/conflict');
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存').click());
  await wait(()=>document.body.innerText.includes('已更新'));
  const note=await page.evaluate(()=>document.querySelector('textarea').value);
  if(note!=='409冲突保留')throw Error('lost '+note);
  const blocked=await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存').disabled);
  if(!blocked)throw Error('conflict save not blocked');
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='保留本次填写，按新版本继续').click());
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存').click());
  await wait(()=>document.body.innerText.includes('暂存成功'));
  const saved=await(await fetch(origin+'/qa/state')).json();
  if(saved.row.deliveryRevision!==2)throw Error('revision '+saved.row.deliveryRevision);
});
await test('fixed QR gates before receipt, after return and reuses original token',async()=>{
  await reset();await go('/customer/order-1/fixed-token');
  await wait(()=>document.body.innerText.includes('调试客户评价'));
  await wait(()=>document.body.innerText.includes('当前尚不能提交调试客户评价')||[...document.querySelectorAll('button')].some(node=>node.textContent==='确认调试服务并提交评价'));
  let enabled=await page.evaluate(()=>[...document.querySelectorAll('button')].some(node=>node.textContent==='确认调试服务并提交评价'&&!node.disabled));
  if(enabled)throw Error('pre-receipt button enabled');
  await fetch(origin+'/qa/debug-receipt');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>[...document.querySelectorAll('button')].some(node=>node.textContent==='确认调试服务并提交评价'&&!node.disabled));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='确认调试服务并提交评价').click());
  await wait(()=>document.body.innerText.includes('调试客户评价已提交'));
  await fetch(origin+'/qa/debug-return');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>!document.body.innerText.includes('调试客户评价已提交'));
  enabled=await page.evaluate(()=>[...document.querySelectorAll('button')].some(node=>node.textContent==='确认调试服务并提交评价'&&!node.disabled));
  if(enabled)throw Error('returned button enabled');
  await fetch(origin+'/qa/debug-receipt');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>[...document.querySelectorAll('button')].some(node=>node.textContent==='确认调试服务并提交评价'&&!node.disabled));
  const state=await(await fetch(origin+'/qa/state')).json();if(state.debug.state.customerToken!=='fixed-token')throw Error('token changed');
});
await test('acceptance preparation transitions, readonly parity and reopen saved fields',async()=>{
  await reset();await go('/acceptance');await wait(()=>document.querySelector('textarea'));
  await page.evaluate(()=>{
    const note=document.querySelector('textarea'),input=document.querySelector('input[type=file]'),files=new DataTransfer();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(note,'提前准备并重开');
    note.dispatchEvent(new Event('input',{bubbles:true}));
    files.items.add(new File(['receipt'],'receipt.txt',{type:'text/plain'}));
    input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await wait(()=>document.body.innerText.includes('receipt.txt'));
  await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存').click());
  await wait(()=>document.body.innerText.includes('暂存成功'));
  await go('/manager');await wait(()=>document.body.innerText.includes('提前准备并重开'));
  if(await page.evaluate(()=>!!document.querySelector('textarea,input[type=file]')))throw Error('readonly editor present');
  await fetch(origin+'/qa/transition');await go('/acceptance');
  await wait(()=>document.querySelector('textarea')?.value==='提前准备并重开');
  const submit=await page.evaluate(()=>[...document.querySelectorAll('button')].find(node=>node.textContent==='提交').disabled);
  if(submit)throw Error('started submit disabled');
});
await test('failed acceptance permission refresh preserves draft and removes write controls',async()=>{
  await reset();await go('/acceptance');await wait(()=>document.querySelector('textarea'));
  await page.evaluate(()=>{
    const note=document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(note,'权限变化保留');
    note.dispatchEvent(new Event('input',{bubbles:true}));
  });
  await fetch(origin+'/qa/fail-reads');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>document.body.innerText.includes('当前资料尚未重新核验'));
  const state=await page.evaluate(()=>({text:document.body.innerText,editor:!!document.querySelector('textarea,input[type=file]'),save:[...document.querySelectorAll('button')].find(node=>node.textContent==='暂存')?.disabled}));
  if(state.editor||!state.save||!state.text.includes('权限变化保留'))throw Error(JSON.stringify(state));
  await fetch(origin+'/qa/fail-reads?value=false');await page.evaluate(()=>window.qaRefresh());
  await wait(()=>document.querySelector('textarea')?.value==='权限变化保留');
});
const result={passed:results.every(item=>item.passed),results};
await fs.writeFile(dir+'/browser-result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
console.log(await page.snapshot());
