// Run after verify-worker-02.mjs in the same ego task space.
const task = await useTaskSpace('ais-address-map-h5-worker-02');
const tabs = await task.tabs();
const page = task.page(tabs.find(t=>t.label).label);
const results = await page.evaluate(async()=>{
  const checks=[],el=id=>document.getElementById(id),click=id=>el(id).click();
  const check=(name,ok)=>{if(!ok)throw Error('FAIL: '+name);checks.push(name);};
  const wait=async predicate=>{const start=Date.now();while(!predicate()){if(Date.now()-start>4000)throw Error('wait timed out: '+predicate);await new Promise(r=>setTimeout(r,5));}};
  const originalFetch=window.fetch;
  let configFail=true,noManager=false;
  window.fetch=(url,options)=>{
    if(String(url).endsWith('/delivery/map-config')){
      if(configFail)return Promise.resolve(fixture.respond({error:{message:'受控配置读取失败'}},503));
      return Promise.resolve(fixture.respond({key:'fixture-js-key',securityJsCode:'fixture-js-code',serviceHost:null}));
    }
    if(noManager&&String(url).includes('/delivery/project-manager?'))return Promise.resolve(fixture.respond({staffId:null,staffName:''}));
    return originalFetch(url,options);
  };
  delete window.AMap;addressMapSdkLoading=null;
  const originalAddress=el('fAddress').value;
  click('btnAddressMap');await wait(()=>!el('addressMapError').hidden);
  check('配置接口失败提示可重试且原地址保留',el('addressMapError').textContent.includes('受控配置')&&!el('addressMapRetry').hidden&&el('fAddress').value===originalAddress);
  configFail=false;click('addressMapRetry');await wait(()=>addressMap.ready&&!addressMap.busy);
  check('无代理时SDK加载前设置securityJsCode',fixture.securityAtLoad.securityJsCode==='fixture-js-code'&&!fixture.securityAtLoad.serviceHost);
  check('配置失败恢复过程无自动设备定位',fixture.geoCalls===3);

  noManager=true;
  fixture.maps.at(-1).events.click({lnglat:{getLng:()=>114,getLat:()=>24}});await wait(()=>!addressMap.busy);
  click('addressMapConfirm');await wait(()=>!state.managerLoading);
  check('无网格保留已选位置并给出负责人阻断提示',state.resolved.longitude===114&&!state.manager.staffId&&!!managerError());
  state.contract={id:'contract',contractId:'fixture-contract',salesman:'销售员'};
  el('fContact').value='联系人';el('fContactPhone').value='123';
  const posts=()=>fixture.calls.filter(c=>c.path==='tickets/delivery').length;
  const before=posts();
  el('ticketForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  check('无匹配负责人不能创建工单',posts()===before&&!state.submitting&&!el('fManagerError').hidden);
  noManager=false;loadManager();await wait(()=>!state.managerLoading);
  fixture.defer('tickets/delivery');
  el('ticketForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  await wait(()=>fixture.pending['tickets/delivery'].length===1);
  click('btnAddressMap');
  el('ticketForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  check('提交中不能打开地图或重复提交',!addressMap.open&&fixture.pending['tickets/delivery'].length===1);
  fixture.pending['tickets/delivery'][0].resolve(fixture.respond({error:{message:'受控保存失败'}},400));
  delete fixture.pending['tickets/delivery'];await wait(()=>!state.submitting);
  check('保存失败可重试且不清除地图来源',state.addressSource==='map'&&state.resolved.longitude===114&&!el('btnSubmit').disabled);

  const ticket=sessionTickets.find(t=>t.addressSource==='map');
  openTicketDetail(ticket);
  check('H5详情展示同一选址地址坐标负责人及其他信息',el('dtBody').textContent.includes(ticket.address)&&el('dtBody').textContent.includes(ticket.latlng)&&el('dtBody').textContent.includes(ticket.manager)&&el('dtBody').textContent.includes(ticket.operator));
  click('dtClose');renderTickets();
  check('列表显示相同地图地址及联系人',el('ticketList').textContent.includes(ticket.address)&&el('ticketList').textContent.includes(ticket.contact));

  fixture.fail['maps/geocode']=1;
  el('fAddress').value='失败后重试手输地址';el('fAddress').dispatchEvent(new Event('input',{bubbles:true}));
  await wait(()=>!el('fAddressError').hidden);
  check('手输识别失败保留原文并废弃地图来源',el('fAddress').value==='失败后重试手输地址'&&state.addressSource==='text'&&!state.resolved);
  click('fAddressError');await wait(()=>state.resolved&&!state.managerLoading);
  check('原有手输错误提示点击重试恢复识别',state.resolved.longitude===113.2);
  // Test current map response after a form reset cannot leak into the next form.
  fixture.defer('maps/reverse');click('btnAddressMap');await wait(()=>fixture.pending['maps/reverse'].length===1);
  const pending=fixture.pending['maps/reverse'][0];resetForm();
  pending.resolve(fixture.respond(fixture.point(119,29)));delete fixture.pending['maps/reverse'];
  await new Promise(r=>setTimeout(r,20));
  check('表单重置后地图迟到响应无副作用',!addressMap.open&&!state.resolved&&state.addressSource==='text'&&el('fAddress').value==='');
  window.fetch=originalFetch;
  check('额外边界检查无未捕获页面错误',fixture.errors.length===0);
  return {passed:checks.length,checks};
});
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
const layout=await page.evaluate(async()=>{
  document.getElementById('btnAddressMap').click();
  const start=Date.now();
  while(!addressMap.ready){if(Date.now()-start>4000)throw Error('map not ready');await new Promise(r=>setTimeout(r,5));}
  const ids=['addressMapSearch','addressMapLocate','addressMapConfirm','addressMapCancel','btnAddressMap'];
  const controls=ids.map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,left:r.left,right:r.right,height:r.height};});
  const formOverflow=document.getElementById('viewForm').scrollWidth>390;
  document.getElementById('addressMapCancel').click();
  if(formOverflow||controls.some(r=>r.left<0||r.right>390||r.height<44))throw Error('390px layout failed');
  return {viewport:390,controls,passed:true};
});
console.log(JSON.stringify({results,layout},null,2));
