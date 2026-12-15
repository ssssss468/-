// Run with ego-browser nodejs -e "await import('file:///.../verify-worker-02.mjs')".
// Only DOM/CDP; all HTTP, SDK and location responses are local fixtures.
const existing = (await listTaskSpaces()).find(s=>s.name==='ais-address-map-h5-worker-02');
const task = existing ? await useTaskSpace('ais-address-map-h5-worker-02') : await createTaskSpace('ais-address-map-h5-worker-02');
const oldTabs = existing ? await task.tabs() : [];
const page = existing ? await task.newPage() : task.page('p1');
for (const tab of oldTabs) if (tab.label && tab.openedBy!=='unknown') await task.page(tab.label).close();
await page.cdp('Emulation.setDeviceMetricsOverride', {width:320,height:640,deviceScaleFactor:1,mobile:true});
const preload = () => {
  const memory = {};
  Object.defineProperty(window, 'localStorage', {value:{
    getItem:k=>memory[k] ?? null, setItem:(k,v)=>{memory[k]=String(v);}, removeItem:k=>{delete memory[k];}
  }});
  const f = window.fixture = {calls:[], pending:{}, fail:{}, sdkAttempts:0, sdkFail:true, geoCalls:0, geoCallbacks:[], maps:[], markers:[], fastGeo:false, createFail:false, errors:[]};
  window.addEventListener('error', e => f.errors.push(e.message));
  const nativeTimer = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...args) => nativeTimer(fn, f.fastGeo && ms===15000 ? 15 : ms, ...args);
  f.point = (longitude=113.12,latitude=23.03,extra={}) => ({longitude,latitude,serviceAddress:'广东省佛山市禅城区祖庙街道测试服务入口',province:'广东省',city:'佛山市',district:'禅城区',town:'祖庙街道',...extra});
  f.defer = path => { f.pending[path] = []; };
  f.respond = (data,status=200) => ({ok:status>=200&&status<300,status,json:async()=>data});
  window.fetch = (url, options={}) => {
    const path = String(url).split('/api/delivery-migrated/')[1];
    f.calls.push({path, options});
    const key = path?.split('?')[0];
    if (f.pending[key]) return new Promise(resolve => f.pending[key].push({resolve, path, options}));
    if (f.fail[key]) { f.fail[key]--; return Promise.resolve(f.respond({error:{message:'受控接口失败'}},503)); }
    if (key==='delivery/map-config') return Promise.resolve(f.respond({key:'fixture-js-key',securityJsCode:'fixture-js-code',serviceHost:'https://fixture.invalid/_AMapService'}));
    if (key==='maps/search') return Promise.resolve(f.respond({items:path.includes('empty')?[]:[
      {id:'1',name:'同名广场 <img src=x onerror=alert(1)>',address:'广东省佛山市禅城区祖庙街道',longitude:113.12,latitude:23.03},
      {id:'2',name:'同名广场',address:'广东省广州市天河区',longitude:113.32,latitude:23.13}
    ]}));
    if (key==='maps/reverse') {
      const q = new URLSearchParams(path.split('?')[1]);
      return Promise.resolve(f.respond(f.point(Number(q.get('longitude')),Number(q.get('latitude')),f.reverseOverride||{})));
    }
    if (key==='maps/geocode') return Promise.resolve(f.respond(f.point(113.2,23.1)));
    if (key==='delivery/project-manager') return Promise.resolve(f.respond({staffId:'new-manager',staffName:'新区域负责人'}));
    if (key?.endsWith('/create-context')) return Promise.resolve(f.respond({needConstruction:false,debugMode:'none',source:{salesUserId:'sales',salesName:'销售员',serviceLevel:'SLA-A',acceptanceRequirement:'none'}}));
    if (key==='tickets/delivery') return Promise.resolve(f.createFail?f.respond({error:{message:'受控服务端拒绝'}},400):f.respond({id:'fixture-ticket',ticketNo:'SC-LOCAL-02',createdAt:'2026-12-15T00:00:00Z'},201));
    if (key==='project-association/fixture-ticket') return Promise.resolve(f.respond({job:{card:'pending'}}));
    throw Error('Unexpected fixture request: '+url);
  };
  const append = Node.prototype.appendChild;
  Node.prototype.appendChild = function(el) {
    if (this!==document.head || el.tagName!=='SCRIPT' || !el.src.startsWith('https://webapi.amap.com/')) return append.call(this,el);
    f.sdkAttempts++; f.securityAtLoad = {...window._AMapSecurityConfig};
    nativeTimer(()=>{
      if (f.sdkFail){ f.sdkFail=false; el.onerror?.(); return; }
      window.AMap = {
        Map:class {
          constructor(element,options){ this.options=options; this.events={};this.destroyed=false;f.maps.push(this);element.textContent='受控地图画布'; }
          on(name,fn){this.events[name]=fn;} add(marker){this.marker=marker;}
          getCenter(){return [116.4,39.9];}
          setZoomAndCenter(zoom,center){this.center=center;}
          destroy(){this.destroyed=true;}
        },
        Marker:class {
          constructor(options){this.options=options;this.events={};f.markers.push(this);}
          on(name,fn){this.events[name]=fn;} setPosition(point){this.point=point;}
        },
        plugin(names,callback){nativeTimer(callback,0);},
        Geolocation:class {
          constructor(options){f.geoOptions=options;}
          getCurrentPosition(callback){f.geoCalls++;f.geoCallbacks.push(callback);}
        }
      };
      el.onload?.();
    },20);
    return el;
  };
};
await page.cdp('Page.addScriptToEvaluateOnNewDocument', {source:'('+preload.toString()+')()'});
await page.goto('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-h5/aiservice-src/client/public/mobile-delivery-home.html');
const results = await page.evaluate(async () => {
  const checks = [];
  const check = (name,ok) => { if(!ok) throw Error('FAIL: '+name); checks.push(name); };
  const el=id=>document.getElementById(id);
  const click=id=>el(id).click();
  const wait = async predicate => {
    const start=Date.now();
    while(!predicate()){if(Date.now()-start>4000)throw Error('wait timed out: '+predicate);await new Promise(r=>setTimeout(r,5));}
  };
  const settle=()=>new Promise(r=>setTimeout(r,30));
  const input=(id,value)=>{el(id).value=value;el(id).dispatchEvent(new Event('input',{bubbles:true}));};
  const mapEvent=(lng,lat)=>({lnglat:{getLng:()=>lng,getLat:()=>lat}});
  const pick=async(lng=113.12,lat=23.03)=>{fixture.maps.at(-1).events.click(mapEvent(lng,lat));await wait(()=>!addressMap.busy);};
  const open=async()=>{click('btnAddressMap');await wait(()=>addressMap.ready&&!addressMap.busy);};
  const formSnapshot=()=>JSON.stringify({value:el('fAddress').value,resolved:state.resolved,province:state.province,city:state.city,district:state.district,town:state.town,source:state.addressSource,manager:state.manager});
  IS_MIAODA_ORIGIN=true; // local fixture only, no real request can leave fetch stub
  click('cardCreate');
  click('btnAddressMap');
  input('addressMapKeyword','加载期间输入的地址');
  await wait(()=>!el('addressMapError').hidden);
  check('SDK加载失败可见且保留表单', !addressMap.ready && !el('addressMapRetry').hidden && el('fAddress').value==='');
  click('addressMapRetry');await wait(()=>addressMap.ready);
  check('加载期间输入不取消SDK初始化',el('addressMapKeyword').value==='加载期间输入的地址');
  check('SDK加载前应用安全配置且代理优先',fixture.securityAtLoad.serviceHost==='https://fixture.invalid/_AMapService'&&!fixture.securityAtLoad.securityJsCode);
  check('打开不自动申请定位或选用搜索结果',fixture.geoCalls===0&&!addressMap.selected);
  check('无坐标不伪造地图初始位置',!fixture.maps.at(-1).options.center);
  input('addressMapKeyword','同名广场');click('addressMapSearch');
  await wait(()=>!addressMap.busy);
  check('搜索候选展示名称及行政区且明确选取',el('addressMapResults').children.length===2&&!addressMap.selected&&el('addressMapConfirm').disabled&&el('addressMapResults').textContent.includes('天河区'));
  check('候选名称按文本渲染',!el('addressMapResults').querySelector('img'));
  el('addressMapResults').querySelector('button').click();await wait(()=>!addressMap.busy);
  check('选候选后逆解析且仅修改预览',addressMap.selected.town==='祖庙街道'&&el('fAddress').value==='');
  let snapshot=formSnapshot();click('addressMapCancel');
  check('取消保留原表单整组值',snapshot===formSnapshot()&&fixture.maps.at(-1).destroyed);

  // A text request already in flight must not overwrite a later map confirmation.
  fixture.defer('maps/geocode');input('fAddress','旧的文本地址');
  await wait(()=>fixture.pending['maps/geocode'].length===1);
  await open();await pick();
  click('addressMapConfirm');await wait(()=>!state.managerLoading);
  const mapSnapshot=formSnapshot();
  fixture.pending['maps/geocode'][0].resolve(fixture.respond(fixture.point(120,30,{district:'旧区域'})));
  delete fixture.pending['maps/geocode'];await settle();
  check('地图确认废弃已发送的旧文本识别响应',formSnapshot()===mapSnapshot);
  check('确认原子回填四级地址坐标和map来源',state.addressSource==='map'&&state.town==='祖庙街道'&&state.resolved.longitude===113.12&&el('fAddress').value===state.resolved.serviceAddress);
  check('确认后刷新负责人',state.manager.staffId==='new-manager');
  check('所有地图请求沿用登录及CSRF头',fixture.calls.filter(c=>c.path?.startsWith('maps/')||c.path==='delivery/map-config').every(c=>c.options.credentials==='include'&&'x-suda-csrf-token' in c.options.headers));

  await open();
  check('已有有效坐标作为初始中心',JSON.stringify(fixture.maps.at(-1).options.center)==='[113.12,23.03]');
  check('重开预填当前地址',el('addressMapKeyword').value===el('fAddress').value);
  snapshot=formSnapshot();
  await pick(113.4,23.2);
  el('addressMapOverlay').click();
  check('遮罩关闭不改变原地址及负责人',snapshot===formSnapshot());
  await open();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
  check('Escape取消关闭',!addressMap.open&&snapshot===formSnapshot());

  const geocodes=()=>fixture.calls.filter(c=>c.path?.startsWith('maps/geocode')).length;
  input('fAddress','待防抖地址');
  const beforeDebounce=geocodes();
  await open();await pick();click('addressMapConfirm');await new Promise(r=>setTimeout(r,650));
  check('地图确认取消待发600ms防抖',geocodes()===beforeDebounce&&state.addressSource==='map');
  input('fAddress','手动修改地址');
  check('地图确认后手改立即清空旧行政区坐标负责人',!state.resolved&&!state.province&&!state.manager.staffId&&state.addressSource==='text');
  check('手改未识别时禁止提交',validateForm().includes('服务地址识别'));
  await wait(()=>state.resolved&&!state.managerLoading);
  check('手改重新识别并匹配负责人',state.resolved.longitude===113.2&&state.manager.staffId==='new-manager'&&buildTicketPayload().addressSource==='text');

  fixture.defer('delivery/project-manager');loadManager();
  await wait(()=>fixture.pending['delivery/project-manager'].length===1);
  input('fAddress','');fixture.pending['delivery/project-manager'][0].resolve(fixture.respond({staffId:'stale',staffName:'旧负责人'}));
  delete fixture.pending['delivery/project-manager'];await settle();
  check('清空地址使旧负责人响应失效并恢复按钮',!state.manager.staffId&&!state.resolved&&!el('btnSubmit').disabled);

  await open();
  fixture.reverseOverride={town:''};await pick();
  check('缺镇街仍允许确认有效省市区位置',!el('addressMapConfirm').disabled&&addressMap.selected.town==='');
  click('addressMapConfirm');await wait(()=>!state.managerLoading);
  const districtRequest=fixture.calls.filter(c=>c.path?.startsWith('delivery/project-manager')).at(-1).path;
  check('缺镇街确认回填空串并沿用区级负责人匹配',state.town===''&&state.manager.staffId==='new-manager'&&!managerError()&&districtRequest.endsWith('&town='));
  await open();
  fixture.reverseOverride={district:''};await pick();
  check('缺区县禁止确认并保留候选点供重试',el('addressMapConfirm').disabled&&!el('addressMapRetry').hidden);
  fixture.reverseOverride={province:'北京市',city:'北京市',district:'朝阳区',town:'大屯街道'};
  click('addressMapRetry');await wait(()=>!addressMap.busy);
  check('直辖市沿用reverse结果可确认',addressMap.selected.city==='北京市'&&!el('addressMapConfirm').disabled);
  fixture.reverseOverride=null;
  fixture.fail['maps/reverse']=1;await pick();
  check('逆解析失败禁止确认且支持重试',!addressMap.selected&&!el('addressMapRetry').hidden);
  click('addressMapRetry');await wait(()=>!addressMap.busy);
  check('逆解析重试成功',!!addressMap.selected);

  fixture.defer('maps/reverse');
  fixture.maps.at(-1).events.click(mapEvent(113.5,23.3));
  fixture.markers.at(-1).events.dragend(mapEvent(113.6,23.4));
  await wait(()=>fixture.pending['maps/reverse'].length===2);
  fixture.pending['maps/reverse'][1].resolve(fixture.respond(fixture.point(113.6,23.4)));await settle();
  fixture.pending['maps/reverse'][0].resolve(fixture.respond(fixture.point(113.5,23.3)));delete fixture.pending['maps/reverse'];await settle();
  check('地图点击和拖动竞态以最后选点为准',addressMap.selected.longitude===113.6);

  input('addressMapKeyword','empty');click('addressMapSearch');await wait(()=>!addressMap.busy);
  check('无结果明确提示且不会确认旧点',el('addressMapStatus').textContent.includes('未找到')&&el('addressMapConfirm').disabled);
  fixture.fail['maps/search']=1;input('addressMapKeyword','重试');click('addressMapSearch');await wait(()=>!addressMap.busy);
  check('搜索失败可重试',!el('addressMapRetry').hidden);
  click('addressMapRetry');await wait(()=>!addressMap.busy);
  check('搜索重试恢复候选',el('addressMapResults').children.length===2);
  fixture.defer('maps/search');click('addressMapSearch');await wait(()=>fixture.pending['maps/search'].length===1);
  input('addressMapKeyword','新词');
  fixture.pending['maps/search'][0].resolve(fixture.respond({items:[{name:'过期搜索',address:'过期地址',longitude:100,latitude:20}]}));
  delete fixture.pending['maps/search'];await settle();
  check('修改搜索词废弃旧搜索响应',el('addressMapResults').children.length===0&&!addressMap.selected);

  click('addressMapLocate');await wait(()=>fixture.geoCallbacks.length===1);
  fixture.geoCallbacks[0]('error',{message:'permission denied'});await settle();
  check('定位拒绝保留搜索和点图能力',!addressMap.busy&&!el('addressMapSearch').disabled&&!el('addressMapRetry').hidden);
  fixture.fastGeo=true;click('addressMapRetry');await wait(()=>fixture.geoCallbacks.length===2);await wait(()=>!addressMap.busy);
  fixture.fastGeo=false;
  fixture.geoCallbacks[1]('complete',{position:{getLng:()=>120,getLat:()=>30}});await settle();
  check('定位超时及迟到回调不会覆盖候选',!addressMap.selected&&!addressMap.busy);
  click('addressMapLocate');await wait(()=>fixture.geoCallbacks.length===3);
  fixture.geoCallbacks[2]('complete',{position:{getLng:()=>113.8,getLat:()=>23.5}});await wait(()=>!addressMap.busy);
  check('主动定位成功后经reverse确认GCJ02位置',addressMap.selected.longitude===113.8&&fixture.geoOptions.convert&&fixture.geoOptions.noIpLocate===3);

  fixture.defer('maps/reverse');fixture.maps.at(-1).events.click(mapEvent(113.9,23.6));
  const closing=fixture.pending['maps/reverse'][0];click('addressMapCancel');delete fixture.pending['maps/reverse'];await open();
  closing.resolve(fixture.respond(fixture.point(113.9,23.6)));await settle();
  check('关闭重开废弃上一窗口响应',addressMap.selected.longitude===state.resolved.longitude&&addressMap.selected.longitude!==113.9);
  await pick();click('addressMapConfirm');await wait(()=>!state.managerLoading);

  // Real form submit event and real payload builder, with controlled backend replies.
  state.contract={id:'contract',contractId:'fixture-contract',salesman:'销售员',salesName:'销售员',salesUserId:'sales'};
  el('fContact').value='联系人';el('fContactPhone').value='内线123';el('fOperator').value='保留运营方信息';
  fixture.createFail=true;
  el('ticketForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>!state.submitting);
  check('创建失败保留地址和来源可重试',state.addressSource==='map'&&state.resolved.longitude===113.12&&!el('successOverlay').classList.contains('show'));
  let body=JSON.parse(fixture.calls.filter(c=>c.path==='tickets/delivery').at(-1).options.body);
  check('创建map来源位于顶层而非values',body.addressSource==='map'&&!('addressSource' in body.values)&&body.values.longitude===113.12&&body.values.town==='祖庙街道'&&body.values.operatorInfo==='保留运营方信息');
  fixture.createFail=false;
  el('ticketForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(()=>!state.submitting);
  check('受控创建成功显示工单编号并保留同一地址',el('successOverlay').classList.contains('show')&&el('successOrderNo').textContent.includes('SC-LOCAL-02')&&sessionTickets[0].address===body.values.serviceAddress);
  click('btnGoList');
  check('完成后reset清理地址来源与解析',!state.resolved&&state.addressSource==='text');
  input('fAddress','再次手输');await wait(()=>state.resolved&&!state.managerLoading);
  const p=buildTicketPayload();p.erpContractId='fixture-contract';await submitTicketToApi(p);
  body=JSON.parse(fixture.calls.filter(c=>c.path==='tickets/delivery').at(-1).options.body);
  check('手输创建提交顶层text及新坐标',body.addressSource==='text'&&body.values.longitude===113.2&&!('addressSource' in body.values));

  click('cardCreate');await open();
  const box=el('addressMapOverlay').getBoundingClientRect(), dialog=el('addressMapOverlay').firstElementChild.getBoundingClientRect();
  const rects=['addressMapSearch','addressMapLocate','addressMapConfirm','addressMapCancel'].map(id=>el(id).getBoundingClientRect());
  check('320px窄屏无横向溢出且按钮至少44px',box.width===320&&dialog.right<=320&&dialog.left>=0&&rects.every(r=>r.width>0&&r.height>=44&&r.right<=320));
  check('候选列表可独立滚动且窗口纵向可滚动',getComputedStyle(el('addressMapResults')).overflowY==='auto'&&getComputedStyle(el('addressMapOverlay').firstElementChild).overflowY==='auto');
  click('addressMapCancel');
  check('所有已关闭地图实例销毁',fixture.maps.every(m=>m.destroyed));
  check('页面无未捕获脚本错误',fixture.errors.length===0);
  return {passed:checks.length,checks,requests:fixture.calls.length,sdkAttempts:fixture.sdkAttempts,locationCalls:fixture.geoCalls,viewport:{width:innerWidth,height:innerHeight}};
});
console.log(JSON.stringify(results,null,2));
