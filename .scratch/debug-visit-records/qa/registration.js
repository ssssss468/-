(async()=>{
 const mode=location.search.slice(1),log=[],url='/api/delivery-migrated/debugging/tickets/order-1';
 const wait=async(fn,label)=>{for(let i=0;i<180;i++){if(fn())return fn();await new Promise(r=>setTimeout(r,45));}throw Error('未出现 '+label+' '+document.body.innerText.slice(-400));};
 const buttons=()=>[...document.querySelectorAll('button')],button=t=>buttons().find(b=>b.textContent.trim()===t&&!b.disabled);
 const click=async t=>(await wait(()=>button(t),t)).click();
 const set=(e,str)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,str);e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));};
 const api=async(endpoint,data)=>{const res=await fetch(endpoint,{method:data?'POST':'GET',headers:{'content-type':'application/json'},body:JSON.stringify(data)});return {code:res.status,data:await res.json()};};
 const expect=(yes,label)=>{if(!yes)throw Error(label);log.push(label);};
 const result=e=>api('/api/fixture/result',{mode,log,error:e?.message});
 try{
  if(mode==='other'){await wait(()=>document.body.innerText.includes('仅本工单'),'拒绝查看');const response=await api(url+'/assist-hours',{requestId:crypto.randomUUID(),visitId:'qa-trip',hours:1,note:'无权限',revision:0});expect(response.code===403,'未指派账号读取和专用写入均拒绝');return await result();}
  const history=await wait(()=>[...document.querySelectorAll('details')].find(e=>e.firstElementChild?.textContent.startsWith('历次执行记录')),'到访列表');history.open=true;
  const expand=()=>{const v=history.querySelector(':scope > details');if(v)v.open=true;};expand();
  if(mode==='makeup'){
   for(const [point,day] of [['arrival','2026-12-15T19:00'],['checkout','2026-12-15T20:00'],['returned','2026-12-16T01:00']]){
    expand();await click('补录漏卡');const form=await wait(()=>history.querySelector('fieldset'),'补卡表单');set(form.querySelector('select'),point);set(form.querySelector('input'),day);set(form.querySelector('textarea'),'漏卡-'+point);await click('保存登记');await wait(()=>history.textContent.includes('漏卡-'+point)&&!history.querySelector('fieldset'),'补卡回读');
   }
   const doc=(await api(url)).data;expect(doc.state.visits[0].makeups.length===3&&doc.state.visits[0].longitude===null,'同趟补到场、签退、跨天回驻点，保留原出发和空到场坐标');
   await click('点击签到');const trip=await wait(()=>history.querySelectorAll(':scope > details')[1],'第二趟');trip.open=true;
   [...trip.querySelectorAll('button')].find(b=>b.textContent==='补录漏卡').click();const form=await wait(()=>trip.querySelector('fieldset'),'第二趟补卡');set(form.querySelector('select'),'departure');set(form.querySelector('input'),'2026-12-16T01:05');set(form.querySelector('textarea'),'第二趟漏出发');await click('保存登记');
   await wait(()=>trip.innerText.includes('第二趟漏出发')&&!trip.querySelector('fieldset'),'出发补卡');const second=(await api(url)).data.state.visits[1];expect(second.makeups[0].point==='departure'&&second.arrivalSource==='location'&&second.departure===undefined,'第二趟漏出发补录，与实际到场定位并列保留');
  }else if(mode==='assistant'){
   expect(!button('补录漏卡')&&!button('暂存签退'),'协助页面仅提供本人工时登记');await click('登记本人工时');await click('保存登记');await wait(()=>history.innerText.includes('请填写正数工时和说明'),'空值提示');
   for(const hours of ['1.5','2']){if(hours==='2')await click('登记本人工时');const form=await wait(()=>history.querySelector('fieldset'),'工时表单');set(form.querySelector('input'),hours);set(form.querySelector('textarea'),'接线复核'+hours);
    if(hours==='2'){
     const latest=(await api(url)).data;
     const intermediate=await api(url+'/assist-hours',{visitId:'qa-trip',revision:latest.revision,requestId:crypto.randomUUID(),hours:1.75,note:'另一窗口核对'});
     expect(intermediate.code===200,'同一协助身份在另一窗口先保存');await click('保存登记');await click('读取最新记录');
     await wait(()=>history.textContent.includes('已读取最新记录'),'冲突回读');expect(form.querySelector('input').value==='2','版本冲突后回读并保留本次输入');
    }
    await click('保存登记');await wait(()=>history.textContent.includes('接线复核'+hours)&&!history.querySelector('fieldset'),'工时回读');}
   const doc=(await api(url)).data;expect(doc.canEdit===false&&doc.assistHours.length===3&&doc.assistHours.at(-1).hours===2,'历次登记保留历史，现值2小时');expect((await api(url,{action:'receipt',revision:doc.revision})).code===403,'协助账号直接调用整单回单被拒绝');
  }else{
   expect(history.innerText.includes('漏卡-arrival')&&history.innerText.includes('无当时定位'),'重开后可查人工补录原因及来源');
   if(mode==='workerReopen'){
    const doc=(await api(url)).data;expect(!('assistHours' in doc)&&!history.innerText.includes('接线复核'),'正式调试人页面与接口均无内部工时');
    expect((await api(url+'/assist-hours',{hours:1,note:'test',visitId:'qa-trip',requestId:crypto.randomUUID(),revision:doc.revision})).code===403,'正式调试人无法代填协助工时');
    const customer=(await api('/api/delivery-migrated/debugging/customer/order-1/fixture-customer')).data;expect(Object.keys(customer).every(k=>['ticketNo','receivedAt'].includes(k)),'客户接口仅返回确认摘要');
   }else{expect(history.innerText.includes('工时更正前')&&history.innerText.includes('当前协助工时')&&history.innerText.includes('接线复核2'),'按到访展示原1.5小时和当前2小时');if(mode!=='hoursReopen')expect(!button('登记本人工时')&&!button('补录漏卡'),'管理或审核只读');}
  }
  await result();
 }catch(e){await result(e);}
})();
