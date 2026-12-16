// Executed inside an isolated headless browser. All input is dispatched to this DOM.
(async()=>{
 const mode=location.search.slice(1),log=[];
 const note=s=>{log.push(s);};
 const wait=async(fn,label)=>{let result;for(let i=0;i<160;i++){if(result=await fn())return result;await new Promise(r=>setTimeout(r,50));}throw Error('timeout '+label+' | '+document.body.innerText.slice(-550));};
 const button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled);
 const click=async t=>(await wait(()=>button(t),t)).click();
 const nav=async t=>(await wait(()=>[...document.querySelectorAll('nav button:not([disabled])')].find(b=>b.querySelector('.node-label')?.textContent===t),t)).click();
 const request=async(path,body)=>{const r=await fetch(path,{method:body?'POST':'GET',body:body&&JSON.stringify(body)});return r.json();};
 const get=()=>request('/api/fixture/state');
 const state=async(fn,label)=>wait(async()=>fn(await get()),label);
 const input=async(value)=>{const e=await wait(()=>[...document.querySelectorAll('label')].find(l=>l.textContent.trim()==='本次完成情况')?.querySelector('textarea'),'summary');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));};
 const file=async(label,name)=>{const e=await wait(()=>document.querySelector(`input[type=file][aria-label="${label}"]:not(:disabled)`),label);const dt=new DataTransfer();dt.items.add(new File(['attachment:'+name],name,{type:'image/png'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));};
 const finish=async(error)=>request('/api/fixture/result',{mode,log,error});
 try{
  await wait(()=>document.querySelector('nav'),'panel');
  if(mode==='work'){
   for(const [index,summary] of ['A','B'].entries()){
    await nav('签到');await click('出发打卡');await state(d=>d.state.pendingDeparture,'depart saved');
    await click('点击签到');await state(d=>d.state.visits.length===index+1,'signed');
    await nav('客户培训');if(index)await click('移除');await file('客户签字培训记录',summary+'.png');
    await wait(()=>document.body.textContent.includes(summary+'.png'),'attachment');await input(summary);
    if(!index){await request('/api/fixture/fail',{action:'save'});await click('暂存签退');await wait(()=>document.body.innerText.includes('隔离写入失败'),'save failure');if(document.querySelector('[role=dialog]'))throw Error('checkout opened after failed save');note('保存失败保留输入且未打开签退');}
    await click('暂存签退');await wait(()=>document.querySelector('[role=dialog]'),'checkout dialog');
    if(!index){await click('取消，继续填写');await input('A2');await click('暂存签退');await wait(()=>document.querySelector('[role=dialog]'),'second dialog');note('首次暂存后取消签退，同次再次填写并暂存');}
    await file('签退照片','checkout-'+summary+'.png');
    if(!index){window.locationFailure=true;await click('签退');await wait(()=>document.querySelector('[role=dialog]')?.innerText.includes('定位失败'),'failed checkout');if((await get()).saves.length!==2)throw Error('checkout duplicated saves');window.locationFailure=false;note('签退定位失败，历史与已选照片保留');}
    await click('签退');await state(d=>d.state.visits[index].outAt,'signed out');await nav('回程打卡');await click('回程打卡');await state(d=>d.state.visits[index].returned,'returned');
   }
   const d=await get();if(JSON.stringify(d.saves.map(s=>s.summary))!=='["A","A2","B"]'||d.state.visits.length!==2)throw Error('snapshot count');note('两趟均由页面依次提交四点，经 HTTP 服务回读');
  }else{
   const h=await wait(()=>[...document.querySelectorAll('details')].find(e=>e.firstElementChild?.textContent.startsWith('历次执行记录')),'history');h.querySelector('summary').click();
   const visits=[...h.querySelectorAll(':scope > details')];if(visits.length!==2)throw Error('visit count');
   for(const [i,v] of visits.entries()){
    v.querySelector('summary').click();const records=[...v.querySelectorAll('details')];if(records.length!==[2,1][i])throw Error('group count');
    for(const [j,r] of records.entries()){r.querySelector('summary').click();const expected=i?'B':j?'A2':'A';if(!r.innerText.includes('本次完成情况：'+expected)||!r.querySelector('a')?.textContent.includes(i?'B.png':'A.png'))throw Error('snapshot content '+expected);const bytes=await (await fetch(r.querySelector('a').href)).text();if(bytes!=='attachment:'+(i?'B.png':'A.png'))throw Error('历史附件内容不符');}
    for(const point of ['出发','到场','签退','回到驻点'])if(!v.innerText.includes(point))throw Error('point '+point);
   }
   if(mode!=='reopened'&&button('暂存签退'))throw Error('read-only violation');note('展开两趟和三次保存，A/A2 原附件及 B 更换后的附件分别可见');
  }
  await finish();
 }catch(error){await finish(error.stack||String(error));}
})();
