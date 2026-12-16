require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Module } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { LicenseCloudChannelService, LICENSE_CLOUD_CHANNEL_FETCH } =
  require('../server/modules/delivery/legacy/modules/subsystem/license-cloud-channel.service.ts');
const response = (rows, extra = {}) => new Response(JSON.stringify({code:20000,data:{recordList:rows},...extra}));
const row = {id:17,entranceName:'真实入口',customCode:'CODE-17',name:'不可信同名字段'};
const keys = [
  'AISERVICE_LICENSE_COMPANY_BASE_URL','AISERVICE_LICENSE_COMPANY_TOKEN','AISERVICE_LICENSE_COMPANY_TIMEOUT_MS',
  'LICENSE_LEGACY_READ_BASE_URL','LICENSE_LEGACY_READ_TOKEN',
];
const original = Object.fromEntries(keys.map(key => [key, process.env[key]]));
test.before(() => { for (const key of keys) delete process.env[key]; });
test.after(() => { for (const key of keys) original[key] === undefined ? delete process.env[key] : process.env[key] = original[key]; });

test('uses exact parkcode POST contract and shared directory environment without legacy IDs', async () => {
  process.env.AISERVICE_LICENSE_COMPANY_BASE_URL = 'https://legacy.example.test/api/';
  process.env.AISERVICE_LICENSE_COMPANY_TOKEN = 'CONTROLLED-TOKEN';
  process.env.AISERVICE_LICENSE_COMPANY_TIMEOUT_MS = '1000';
  try {
    let observed;
    const service = new LicenseCloudChannelService(async (url,options) => {
      observed={url,options};
      return response([row]);
    });
    const result=await service.list(' PARK-A ');
    assert.equal(observed.url,'https://legacy.example.test/api/admin/license_apply/get_channel_info');
    assert.equal(observed.options.method,'POST');
    assert.equal(observed.options.redirect,'error');
    assert.deepEqual(JSON.parse(observed.options.body),{parkCode:'PARK-A'});
    assert.equal(observed.options.headers['X-Token'],'CONTROLLED-TOKEN');
    assert.ok(observed.options.signal instanceof AbortSignal);
    assert.deepEqual(result.channels,[{id:'17',name:'真实入口',code:'CODE-17'}]);
    assert.equal(result.parkCode,'PARK-A');
    assert.equal(result.source,'legacy-9527');
    assert.ok(Number.isFinite(Date.parse(result.fetchedAt)));
  } finally { for(const key of keys) delete process.env[key]; }
});

test('real source ID is mandatory but optional name/code may remain empty', async () => {
  const service=new LicenseCloudChannelService(async()=>response([{id:'A',entranceName:null},{id:'B',customCode:''}]));
  assert.deepEqual((await service.list('PARK')).channels,[{id:'A',name:'',code:''},{id:'B',name:'',code:''}]);
  for(const item of [{},{id:''},{id:{}},{id:1.5},{id:'A',entranceName:{}},{id:'A',customCode:[]}]) {
    await assert.rejects(new LicenseCloudChannelService(async()=>response([item])).list('PARK'),/稳定ID|字段类型/);
  }
});

test('rejects HTTP, business, missing/invalid recordList, bad rows, duplicate IDs and empty sources', async () => {
  const cases=[
    [()=>new Response('{}',{status:403}),/HTTP 403/],
    [()=>new Response('html'),/返回格式/],
    [()=>new Response(JSON.stringify([])),/返回格式/],
    [()=>new Response(JSON.stringify({code:401,data:{recordList:[row]}})),/业务请求未成功/],
    [()=>new Response(JSON.stringify({data:{recordList:[row]}})),/业务请求未成功/],
    [()=>new Response(JSON.stringify({code:20000,data:{list_data:[row]}})),/recordList/],
    [()=>new Response(JSON.stringify({code:20000,data:{recordList:{}}})),/recordList/],
    [()=>response([null]),/记录格式/],
    [()=>response([[]]),/记录格式/],
    [()=>response([row,{...row,id:'17'}]),/重复ID/],
    [()=>response([]),/没有可选/],
  ];
  for(const [factory,pattern] of cases)
    await assert.rejects(new LicenseCloudChannelService(async()=>factory()).list('PARK'),pattern);
});

test('selection re-fetches the same parkcode and returns only latest trusted source fields', async () => {
  const calls=[];
  let current={...row};
  const service=new LicenseCloudChannelService(async(_url,options)=>{
    calls.push(JSON.parse(options.body).parkCode);
    return response([current]);
  });
  await service.list('PARK-A');
  current={...row,entranceName:'源目录已更新',customCode:'NEW-17'};
  const selected=await service.validateSelected('PARK-A',[17]);
  assert.deepEqual(calls,['PARK-A','PARK-A']);
  assert.deepEqual(selected,[{id:'17',name:'源目录已更新',code:'NEW-17'}]);
  await assert.rejects(service.validateSelected('PARK-A',[{id:'17',name:'客户端伪造'}]),/选择参数无效/);
});

test('removed or cross-park IDs are rejected after source recheck', async () => {
  let removed=false;
  const service=new LicenseCloudChannelService(async(_url,options)=>{
    const {parkCode}=JSON.parse(options.body);
    return response(parkCode==='PARK-A'&&!removed?[row]:[{id:'B-1',entranceName:'另一车场'}]);
  });
  assert.equal((await service.validateSelected('PARK-A',['17']))[0].id,'17');
  await assert.rejects(service.validateSelected('PARK-B',['17']),/不属于当前正式parkcode或已移除/);
  removed=true;
  await assert.rejects(service.validateSelected('PARK-A',['17']),/不属于当前正式parkcode或已移除/);
});

test('invalid selection or missing parkcode does not query an arbitrary directory', async () => {
  let requests=0;
  const service=new LicenseCloudChannelService(async()=>{requests++;return response([row]);});
  for(const value of ['',null,{},17])await assert.rejects(service.list(value),/缺少业务parkcode/);
  for(const ids of [undefined,[],{},[''],[null],[17,'17']])
    await assert.rejects(service.validateSelected('PARK',ids),/选择|重复/);
  assert.equal(requests,0);
});

test('timeout, network, address errors remain explicit and invalid timeout config safely falls back', async () => {
  await assert.rejects(new LicenseCloudChannelService(async()=>{throw new DOMException('controlled','TimeoutError');}).list('PARK'),/读取超时/);
  await assert.rejects(new LicenseCloudChannelService(async()=>{throw new Error('controlled');}).list('PARK'),/连接失败/);
  process.env.AISERVICE_LICENSE_COMPANY_BASE_URL='not a url';
  await assert.rejects(new LicenseCloudChannelService(async()=>response([row])).list('PARK'),/地址配置无效/);
  delete process.env.AISERVICE_LICENSE_COMPANY_BASE_URL;
  process.env.AISERVICE_LICENSE_COMPANY_TIMEOUT_MS='0.5';
  try { assert.equal((await new LicenseCloudChannelService(async()=>response([row])).list('PARK')).channels.length,1); }
  finally { delete process.env.AISERVICE_LICENSE_COMPANY_TIMEOUT_MS; }
});

test('real Nest ApplicationContext resolves optional fetch dependency and supports explicit test injection', async () => {
  class DefaultModule {}
  Module({providers:[LicenseCloudChannelService]})(DefaultModule);
  const application=await NestFactory.createApplicationContext(DefaultModule,{logger:false,abortOnError:false});
  try {assert.ok(application.get(LicenseCloudChannelService) instanceof LicenseCloudChannelService);}
  finally {await application.close();}
  class InjectedModule {}
  Module({providers:[LicenseCloudChannelService,{provide:LICENSE_CLOUD_CHANNEL_FETCH,useValue:async()=>response([row])}]})(InjectedModule);
  const injected=await NestFactory.createApplicationContext(InjectedModule,{logger:false,abortOnError:false});
  try {assert.equal((await injected.get(LicenseCloudChannelService).list('PARK')).channels[0].id,'17');}
  finally {await injected.close();}
});

test('new legacy directory configuration takes priority over old aliases and preserves API prefix', async () => {
  Object.assign(process.env, {
    LICENSE_LEGACY_READ_BASE_URL: 'https://current.example.test/directory/api/',
    LICENSE_LEGACY_READ_TOKEN: 'NEW-CONTROLLED-TOKEN',
    AISERVICE_LICENSE_COMPANY_BASE_URL: 'https://old.example.test/api',
    AISERVICE_LICENSE_COMPANY_TOKEN: 'OLD-CONTROLLED-TOKEN',
  });
  try {
    let observed;
    const service = new LicenseCloudChannelService(async (url, options) => {
      observed = { url, options };
      return response([row]);
    });
    await service.list('PARK-A');
    assert.equal(observed.url, 'https://current.example.test/directory/api/admin/license_apply/get_channel_info');
    assert.equal(observed.options.headers['X-Token'], 'NEW-CONTROLLED-TOKEN');
    delete process.env.LICENSE_LEGACY_READ_BASE_URL;
    delete process.env.LICENSE_LEGACY_READ_TOKEN;
    await service.list('PARK-A');
    assert.equal(observed.url, 'https://old.example.test/api/admin/license_apply/get_channel_info');
    assert.equal(observed.options.headers['X-Token'], 'OLD-CONTROLLED-TOKEN');
  } finally {
    for (const key of keys) delete process.env[key];
  }
});
