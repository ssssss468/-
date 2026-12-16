// Executed inside an isolated headless browser. All input is dispatched to this DOM.
(async()=>{
 const mode=window.qaMode,log=[];
 const note=s=>{log.push(s);};
 const wait=async(fn,label)=>{let result;for(let i=0;i<160;i++){if(result=await fn())return result;await new Promise(r=>setTimeout(r,50));}throw Error('timeout '+label+' | '+document.body.innerText.slice(-550));};
 const button=t=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t&&!b.disabled&&b.getClientRects().length>0);
 const click=async t=>(await wait(()=>button(t),t)).click();
 const nav=async t=>(await wait(()=>[...document.querySelectorAll('nav button:not([disabled])')].find(b=>b.querySelector('.node-label')?.textContent===t),t)).click();
 const request=async(path,body)=>{const r=await fetch(path,{method:body?'POST':'GET',body:body&&JSON.stringify(body)});return r.json();};
 const get=()=>request('/api/fixture/state');
 const state=async(fn,label)=>wait(async()=>fn(await get()),label);
 const input=async(value)=>{const e=await wait(()=>[...document.querySelectorAll('label')].find(l=>l.textContent.trim()==='本次完成情况')?.querySelector('textarea'),'summary');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));};
 const file=async(label,name)=>{const e=await wait(()=>document.querySelector(`input[type=file][aria-label="${label}"]:not(:disabled)`),label);const dt=new DataTransfer();dt.items.add(new File(['attachment:'+name],name,{type:'image/png'}));e.files=dt.files;e.dispatchEvent(new Event('change',{bubbles:true}));};
  const url='/api/delivery-migrated/debugging/tickets/order-1';
 const api=async(endpoint,body)=>{const r=await fetch(endpoint,{method:body?'POST':'GET',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {code:r.status,data:await r.json()};};
 const finish=async(error)=>{const measured={width:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,entry:location.pathname};if(!error&&(innerWidth!==qaWidth||measured.scroll>measured.client+1))error='viewport overflow '+JSON.stringify(measured);return request('/api/fixture/result',{mode,log,error,measured});};
 const check=(yes,label)=>{if(!yes)throw Error(label);note(label);};
 const set=(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));};
 const history=()=>[...document.querySelectorAll('details')].find(e=>e.firstElementChild?.textContent.startsWith('历次执行记录'));
 const openTrip=async n=>{const h=await wait(history,'历史');h.open=true;const trip=await wait(()=>h.querySelectorAll(':scope > details')[n],'到访历史同步');trip.open=true;return trip;};
 try{
   if(mode==='other'){
  await wait(()=>document.querySelector('[role=alert]'),'无任务');const denied=[await api(url),await api(url+'/review-execution'),await api(url,{action:'receipt',revision:(await get()).revision}),await api(url+'/assist-hours',{visitId:'visit-1',revision:0,requestId:crypto.randomUUID(),hours:2,note:'测试'})];check(denied.every(r=>r.code===403),'无关人任务入口及四个直接读写请求拒绝');return await finish();
 }
 if(mode==='list'){await wait(()=>document.querySelector('article li'),'任务列表');const text=document.querySelector('article li').innerText;check(text.includes('协助调试')&&!text.includes('已完成'),'协助列表仍为办理中 '+text);return await finish();}
 if(mode==='hours'){
  const trip=await openTrip(0);for(const hours of [1.5,2]){trip.querySelector('button:not(:disabled)').click();const form=await wait(()=>trip.querySelector('fieldset'),'工时登记');set(form.querySelector('input'),String(hours));set(form.querySelector('textarea'),'复核线路'+hours);
   if(hours===2){const latest=(await api(url)).data;check((await api(url+'/assist-hours',{visitId:latest.state.visits[0].id,revision:latest.revision,requestId:crypto.randomUUID(),hours:1.75,note:'另一窗口'})).code===200,'并发工时另窗成功');await click('保存登记');await click('读取最新记录');await wait(()=>trip.textContent.includes('已读取最新记录'),'冲突回读');check(form.querySelector('input').value==='2','冲突后保留输入');}
   await click('保存登记');await wait(()=>!trip.querySelector('fieldset')&&trip.innerText.includes('复核线路'+hours),'已保存工时');}check(!button('暂存签退')&&(await api(url,{action:'receipt',revision:(await get()).revision})).code===403,'协助只可登记本人，不能提交回单');return await finish();}
  if(mode==='pc'){const tab=await wait(()=>[...document.querySelectorAll('[role=tab]')].find(t=>t.textContent==='工单轨迹与进度'),'工单轨迹与进度');tab.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}));}
 await wait(history,'执行面板');
 if(['reject','rereview'].includes(mode)){
  const d=(await api(url+'/review-execution')).data;check(d.saves.map(r=>r.summary).join('/')===(mode==='reject'?'A/A2/B':'A/A2/B/退回后复核'),'审核读取各次保存');const select=await wait(()=>document.querySelector('[aria-label="审核结果"]'),'审核结果');set(select,mode==='reject'?'rejected':'approved');if(mode==='reject'){set(await wait(()=>[...document.querySelectorAll('label')].find(l=>l.innerText.includes('不通过原因'))?.querySelector('textarea'),'原因'),'复核资料');}await click('提交审核结果');await state(d=>d.state.reviewResult===(mode==='reject'?'returned':'approved'),'审核已提交');check(!button('暂存签退'),'审核页执行信息只读');return await finish();
 }
 if(mode==='resubmit'){await nav('客户培训');await input('退回后复核');await click('保存进度');await state(d=>d.saves.length===4,'追加快照');await click('提交调试回单');await state(d=>d.status==='pending_customer_acceptance','重提交');check((await get()).saves.map(s=>s.summary).join('/')==='A/A2/B/退回后复核','退回后 H5 保存并重提，原三次仍可查');return await finish();}
  if(mode==='work'){
   for(const [index,summary] of ['A','B'].entries()){
       await nav('签到');if(!index){await click('出发打卡');await state(d=>d.state.pendingDeparture,'depart saved');}else await request('/api/fixture/next-day',{});
    await click('点击签到');await state(d=>d.state.visits.length===index+1,'signed');
        if(index){const trip=await openTrip(1);[...trip.querySelectorAll('button')].find(b=>b.textContent==='补录漏卡').click();const form=await wait(()=>trip.querySelector('fieldset'),'漏卡表单');set(form.querySelector('select'),'departure');set(form.querySelector('input'),'2026-12-16T17:55');set(form.querySelector('textarea'),'第二趟漏出发');await click('保存登记');await wait(()=>trip.innerText.includes('第二趟漏出发')&&!trip.querySelector('fieldset'),'补录已存');history().open=false;}
    await nav('客户培训');if(index)await click('移除');await file('客户签字培训记录',summary+'.png');
    await wait(()=>document.body.textContent.includes(summary+'.png'),'attachment');await input(summary);
    if(!index){await request('/api/fixture/fail',{action:'save'});await click('暂存签退');await wait(()=>document.body.innerText.includes('隔离写入失败'),'save failure');if(document.querySelector('[role=dialog][data-state=open]'))throw Error('checkout opened after failed save');note('保存失败保留输入且未打开签退');}
        if(!index){await request('/api/fixture/fail',{action:'dropAfterSave'});await click('暂存签退');await state(d=>d.saves.length===1,'已落库响应断开');await wait(()=>button('暂存签退'),'可重试');}
    await click('暂存签退');await wait(()=>document.querySelector('[role=dialog][data-state=open]'),'checkout dialog');if(!index)check((await get()).saves.length===1,'保存响应断开后重试只生成一条快照');
    if(!index){await click('取消，继续填写');const dates=[...document.querySelectorAll('input[type=datetime-local]')];set(dates[0],'2026-12-15T16:00');set(dates[1],'2026-12-15T17:00');await click('完成客户培训');await wait(()=>button('继续下一项'),'培训任务完成回显');await input('A2');await click('暂存签退');await wait(()=>document.querySelector('[role=dialog][data-state=open]'),'second dialog');note('首次暂存后取消签退，同次再次填写并暂存');}
    await file('签退照片','checkout-'+summary+'.png');
    if(!index){window.locationFailure=true;await click('签退');await wait(()=>document.querySelector('[role=dialog][data-state=open]')?.innerText.includes('定位失败'),'failed checkout');if((await get()).saves.length!==2)throw Error('checkout duplicated saves');window.locationFailure=false;note('签退定位失败，历史与已选照片保留');}
    await click('签退');await state(d=>d.state.visits[index].outAt,'signed out');await nav('回程打卡');await click('回程打卡');await state(d=>d.state.visits[index].returned,'returned');
   }
   const d=await get();if(JSON.stringify(d.saves.map(s=>s.summary))!=='["A","A2","B"]'||d.state.visits.length!==2)throw Error('snapshot count');check(d.state.visits[0].at.slice(0,10)!==d.state.visits[1].at.slice(0,10),'隔离时钟跨自然日到访，有定位和人工补录');
  }else{
   const h=await wait(()=>[...document.querySelectorAll('details')].find(e=>e.firstElementChild?.textContent.startsWith('历次执行记录')),'history');h.querySelector('summary').click();
   const visits=[...h.querySelectorAll(':scope > details')];if(visits.length!==2)throw Error('visit count');
   for(const [i,v] of visits.entries()){
    v.querySelector('summary').click();const records=[...v.querySelectorAll('details')];if(records.length!==[2,1][i])throw Error('group count');
    for(const [j,r] of records.entries()){r.querySelector('summary').click();const expected=i?'B':j?'A2':'A';if(!r.innerText.includes('本次完成情况：'+expected)||!r.querySelector('a')?.textContent.includes(i?'B.png':'A.png'))throw Error('snapshot content '+expected);if(!r.innerText.includes('当时已完成任务：'+(expected==='A2'?'客户培训':'无')))throw Error('任务快照 '+expected);const bytes=await (await fetch(r.querySelector('a').href)).text();if(bytes!=='attachment:'+(i?'B.png':'A.png'))throw Error('历史附件内容不符');}
    for(const point of ['出发','到场','签退','回到驻点'])if(!v.innerText.includes(point))throw Error('point '+point);
   }
      const privileged=['pc','review','assistRead'].includes(mode);check(h.innerText.includes('复核线路2')===privileged,'按角色回显工时');check(h.innerText.includes('第二趟漏出发')&&h.innerText.includes('无当时定位'),'保留补卡原因与来源');
   const data=(await api(mode==='pc'?url.replace('/debugging/','/debugging/manager/'):mode==='review'?url+'/review-execution':url)).data;check(data.saves.map(r=>r.summary).join('/')==='A/A2/B'&&(!privileged?!('assistHours' in data):data.assistHours.map(r=>r.hours).join('/')==='1.5/1.75/2'),'角色接口快照与工时版本一致');
      if(mode==='legacyFallback'||mode==='pc'){const detail=(await api('/api/delivery-migrated/tickets/order-1')).data;const serialized=JSON.stringify(detail.execRecords);check(detail.execRecords.some(r=>r.executionPayload?.save?.summary==='A2')&&!serialized.includes('assistHours')&&!serialized.includes('复核线路'),'通用详情真实执行记录序列化保留暂存、过滤内部工时');}
   if(mode==='legacyRedirect')check(location.pathname.includes('/m/work/'),'旧入口自动进入本人任务');if(mode==='legacyFallback')check(location.pathname.includes('/m/tickets/')&&document.body.innerText.includes('工单执行'),'旧详情回退仍可读同一历史');
   if(mode==='reopened'||mode==='review'){check((await api(url+'/assist-hours',{visitId:data.state.visits[0].id,revision:data.revision,requestId:crypto.randomUUID(),hours:1,note:'代填'})).code===403,'禁止代填协助工时');}
   if(mode==='review')check((await api(url,{action:'receipt',revision:data.revision})).code===403,'审核成员不能代办回单');
   if(privileged&&button('暂存签退'))throw Error('read-only violation');note('展开两趟和三次保存，A/A2 原附件及 B 更换后的附件分别可见');
  }
  await finish();
 }catch(error){await finish(error.stack||String(error));}
})();





