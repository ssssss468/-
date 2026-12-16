const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
function compile(file,require){const m=new Module(file,module);m.require=require;m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
let address='测试地址',status='complete',position=[113.1,23.03],kind='html5',options;
const {locateForCheckin}=compile(root+'/client/src/delivery/legacy/pages/ticket-detail/amap-checkin.ts',()=>({loadMap:async()=>({plugin:(_,ready)=>ready(),Geolocation:class{constructor(o){options=o}getCurrentPosition(done){done(status,{position:{getLng:()=>position[0],getLat:()=>position[1]},formattedAddress:address,location_type:kind})}}})}));
class BusinessError extends Error{}
const {resolveCheckinAddress}=compile(root+'/server/modules/delivery/legacy/modules/ticket/amap-checkin-address.ts',()=>({BadRequestException:BusinessError,ServiceUnavailableException:BusinessError}));
(async()=>{
 const point=await locateForCheckin();assert.deepEqual(point,{longitude:113.1,latitude:23.03,address:'测试地址'});assert.equal(options.convert,true);assert.equal(options.noIpLocate,3);
 address='';await assert.rejects(locateForCheckin(),/地址解析失败/);address='测试地址';
 position=[0,0];await assert.rejects(locateForCheckin(),/有效现场位置/);position=[113,23];kind='ip';await assert.rejects(locateForCheckin(),/有效现场位置/);kind='html5';status='error';await assert.rejects(locateForCheckin(),/定位失败/);
 await assert.rejects(resolveCheckinAddress(0,0),/真实签到位置/);
 const originalFetch=global.fetch,originalKey=process.env.AMAP_WEB_SERVICE_KEY;
 try{
  process.env.AMAP_WEB_SERVICE_KEY='test-only';global.fetch=async()=>({ok:true,json:async()=>({status:'1',regeocode:{formatted_address:'真实服务地址测试'}})});
  assert.equal(await resolveCheckinAddress(113,23),'真实服务地址测试');
  global.fetch=async()=>({ok:true,json:async()=>({status:'0',infocode:'10001'})});await assert.rejects(resolveCheckinAddress(113,23),/10001/);
  global.fetch=async()=>{throw Error('network')};await assert.rejects(resolveCheckinAddress(113,23),/解析失败/);
 }finally{global.fetch=originalFetch;if(originalKey===undefined)delete process.env.AMAP_WEB_SERVICE_KEY;else process.env.AMAP_WEB_SERVICE_KEY=originalKey;}
 // ---------- 调试签到对齐施工标准形态（2026-12-15 工单01）：schema 兼容 + 服务端/前端接线 ----------
 const arrival=compile(root+'/shared/delivery-source/arrival-time.ts',require);
 const {debuggingState}=compile(root+'/shared/delivery-source/debugging-execution.ts',id=>id==='./arrival-time'?arrival:require(id));
 const oldVisit={departedAt:null,at:'2026-12-15T01:00:00.000Z',longitude:113.1,latitude:23.03,staffId:'s1',userId:'u1',outAt:null,outFile:null,signFile:{name:'a.jpg',url:'https://example.com/a.jpg',filePath:'debugging/t/a.jpg'}};
 assert.equal(debuggingState.parse({visits:[oldVisit]}).visits[0].address,'','历史签到记录无地址时兜底空串，不破坏存量数据');
 assert.equal(debuggingState.parse({visits:[{...oldVisit,address:'广东省佛山市禅城区'}]}).visits[0].address,'广东省佛山市禅城区','新签到记录保存逆地理地址');
 const svc=fs.readFileSync(root+'/server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts','utf8');
 assert.ok(svc.includes("import {resolveCheckinAddress} from './amap-checkin-address'"),'调试签到服务必须复用施工已有逆地理解析入口');
 const resolveAt=svc.indexOf('const address=await resolveCheckinAddress(cmd.longitude,cmd.latitude)');
 const pushAt=svc.indexOf('state.visits.push({departedAt:state.departedAt,at:now');
 const pushEnd=svc.indexOf('signFile:cmd.file??null});',pushAt);
 assert.ok(resolveAt>0&&pushAt>resolveAt&&pushEnd>pushAt,'签到落库前必须先解析地址：无效坐标先拒绝、不落库');
 assert.ok(svc.slice(resolveAt,pushEnd).includes('address,'),'解析出的地址必须写入 visits 签到记录');
 console.log('PASS: AMap GCJ02 location, zero/IP rejection, permission failure, server address resolution and failure handling, debugging checkin alignment (schema compat + wiring)');
})().catch(e=>{console.error(e);process.exitCode=1});
