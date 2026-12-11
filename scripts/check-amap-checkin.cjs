const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
function compile(file,require){const m=new Module(file,module);m.require=require;m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
let status='complete',position=[113.1,23.03],kind='html5',options;
const {locateForCheckin}=compile(root+'/client/src/delivery/legacy/pages/ticket-detail/amap-checkin.ts',()=>({loadMap:async()=>({plugin:(_,ready)=>ready(),Geolocation:class{constructor(o){options=o}getCurrentPosition(done){done(status,{position:{getLng:()=>position[0],getLat:()=>position[1]},formattedAddress:'测试地址',location_type:kind})}}})}));
class BusinessError extends Error{}
const {resolveCheckinAddress}=compile(root+'/server/modules/delivery/legacy/modules/ticket/amap-checkin-address.ts',()=>({BadRequestException:BusinessError,ServiceUnavailableException:BusinessError}));
(async()=>{
 const point=await locateForCheckin();assert.deepEqual(point,{longitude:113.1,latitude:23.03,address:'测试地址'});assert.equal(options.convert,true);assert.equal(options.noIpLocate,3);
 position=[0,0];await assert.rejects(locateForCheckin(),/有效现场位置/);position=[113,23];kind='ip';await assert.rejects(locateForCheckin(),/有效现场位置/);kind='html5';status='error';await assert.rejects(locateForCheckin(),/定位失败/);
 await assert.rejects(resolveCheckinAddress(0,0),/真实签到位置/);
 const originalFetch=global.fetch,originalKey=process.env.AMAP_WEB_SERVICE_KEY;
 try{
  process.env.AMAP_WEB_SERVICE_KEY='test-only';global.fetch=async()=>({ok:true,json:async()=>({status:'1',regeocode:{formatted_address:'真实服务地址测试'}})});
  assert.equal(await resolveCheckinAddress(113,23),'真实服务地址测试');
  global.fetch=async()=>({ok:true,json:async()=>({status:'0',infocode:'10001'})});await assert.rejects(resolveCheckinAddress(113,23),/10001/);
  global.fetch=async()=>{throw Error('network')};await assert.rejects(resolveCheckinAddress(113,23),/解析失败/);
 }finally{global.fetch=originalFetch;if(originalKey===undefined)delete process.env.AMAP_WEB_SERVICE_KEY;else process.env.AMAP_WEB_SERVICE_KEY=originalKey;}
 console.log('PASS: AMap GCJ02 location, zero/IP rejection, permission failure, server address resolution and failure handling');
})().catch(e=>{console.error(e);process.exitCode=1});
