require('reflect-metadata');
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
const common=require('@nestjs/common');
const {NestFactory,APP_GUARD,Reflector}=require('@nestjs/core');
const core=require('@lark-apaas/fullstack-nestjs-core');
const {PermissionService,AuthZPaasGuard}=require('@lark-apaas/nestjs-authzpaas');
const {PgDialect}=require('drizzle-orm/pg-core');
const root=path.resolve(__dirname,'..');
const cache=new Map();
function load(relative){
  const file=path.resolve(root,relative);
  if(cache.has(file))return cache.get(file).exports;
  const m=new Module(file,module);cache.set(file,m);m.paths=module.paths;
  m.require=name=>{
    if(/(?:directory\.service|customer-sms|briefing\.service|debugging-execution\.service|acceptance-execution\.service|ticket-support\.service)$/.test(name))
      return new Proxy({},{get:(_,key)=>class{static name=key;}});
    if(name.startsWith('@shared/'))return load('shared/'+name.slice(8)+'.ts');
    if(name.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(file),name+'.ts')));
    return require(name);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true
  }}).outputText,file);
  return m.exports;
}
const session=load('server/modules/employee-auth/employee-session.ts');
const actors=load('server/modules/employee-auth/employee-actor.ts');
const {EmployeeAuthService,EMPLOYEE_COOKIE}=load('server/modules/employee-auth/employee-auth.service.ts');
const {EmployeeIdentityGuard,employeeTaskApi}=load('server/modules/employee-auth/employee-identity.guard.ts');
const {EmployeeAuthController}=load('server/modules/employee-auth/employee-auth.controller.ts');
const {EmployeeFileAccess,EmployeeFilesController}=load('server/modules/employee-auth/employee-files.ts');
const secret='isolated-employee-auth-secret-32-characters-minimum';
const first='11111111-1111-4111-8111-111111111111',second='22222222-2222-4222-8222-222222222222';

test('普通短信人员仅开放有本人权限检查的任务接口',()=>{
  for(const route of ['/api/delivery-migrated/mobile-work','/api/delivery-migrated/construction/tickets/id','/api/employee-files/upload'])
    assert.equal(employeeTaskApi(route,'POST'),true);
  assert.equal(employeeTaskApi('/api/service-center/metadata','GET'),true);
  for(const route of ['/api/delivery-migrated/settings/params','/api/service-center/metadata','/api/work-archive','/api/responsibility-sync'])
    assert.equal(employeeTaskApi(route,'POST'),false);
});

test('员工会话签名拒绝篡改、跨用途、过期和非法载荷',()=>{
  const now=Date.now(),value={staffId:first,userId:'platform-one',phoneHash:'hash',expiresAt:now+3600000};
  const token=session.issueEmployeeSession(value,secret);
  assert.deepEqual(session.readEmployeeSession(token,secret,now),value);
  assert.equal(session.readEmployeeSession(token+'x',secret,now),null);
  assert.equal(session.readEmployeeSession(token,secret+'x',now),null);
  assert.equal(session.readEmployeeSession(token,secret,now+3600001),null);
  assert.equal(session.readEmployeeSession(token+'.extra',secret,now),null);
  assert.equal(session.readEmployeeSession({},secret,now),null);
  assert.equal(session.readEmployeeSession(session.issueEmployeeSession({...value,staffId:'other'},secret),secret,now),null);
  assert.equal(session.readEmployeeSession(session.issueEmployeeSession({...value,expiresAt:now+9*3600000},secret),secret,now),null);
});

test('手机号规范化与独立人员身份不依赖飞书账号',()=>{
  assert.equal(session.normalizeEmployeePhone('+86 138-0013-8000'),'13800138000');
  assert.equal(session.normalizeEmployeePhone('008613800138000'),'13800138000');
  assert.equal(session.normalizeEmployeePhone('13800138000<script>'),null);
  assert.equal(session.normalizeEmployeePhone('123'),null);
  assert.equal(actors.employeeStaffId(actors.employeeSubject(first)),first);
  assert.equal(actors.employeeStaffId('aiservice-employee:../../other'),null);
  assert(actors.isAssignedEmployee({staffId:first},actors.employeeSubject(first)));
  assert(!actors.isAssignedEmployee({staffId:second},actors.employeeSubject(first)));
});

test('真实Nest守卫顺序与短信会话的完整HTTP路径',async t=>{
  const before={enabled:process.env.AISERVICE_EMPLOYEE_LOGIN_ENABLED,secret:process.env.AISERVICE_CUSTOMER_SESSION_SECRET};
  process.env.AISERVICE_EMPLOYEE_LOGIN_ENABLED='true';process.env.AISERVICE_CUSTOMER_SESSION_SECRET=secret;
  const people=[
    {id:first,name:'隔离人员一',phone:'13800138000',platformUserId:'platform-one',status:'active'},
    {id:second,name:'隔离外部人员',phone:'13900139000',platformUserId:null,status:'active'}
  ];
  const dialect=new PgDialect();
  const db={select(){return {from(){return {where(predicate){const q=dialect.sqlToQuery(predicate);const rows=people.filter(p=>{
    return [...q.sql.matchAll(/"[^"]+"\."([^"]+)" = \$(\d+)/g)].every(([,field,position])=>{
      const key=field.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());return p[key]===q.params[Number(position)-1];
    });
  });return {limit:async n=>rows.slice(0,n)};}};}};}};
  let unavailable=false,cooling=false,codeActive=false,roleFailure=false,nativeRole='aiservice_admin';
  const roleCalls=[];
  const directory={async loginStaff(phone){if(unavailable)throw new common.ServiceUnavailableException('目录不可用');return people.find(p=>p.status==='active'&&p.phone===phone)||null;}};
  const sms={async send(){if(cooling)return false;cooling=true;codeActive=true;return true;},async verify(phone,code,aud){
    if(aud!=='employee'||code!=='0123'||!codeActive)return false;codeActive=false;return true;
  }};
  const access=new EmployeeAuthService(db,directory,sms);
  const context={history:[],current:{appId:'app_17jva2s4uvj'},setContext(value){this.current=value;this.history.push(value);},getContext(){return this.current;}};
  const roleResponse=async userID=>{
    roleCalls.push({userID,roleFailure});
    const payload={data:{roleList:userID==='platform-native'?[nativeRole]:['delivery_manager']}};
    return {ok:!roleFailure,status:roleFailure?500:200,json:async()=>payload,text:async()=>JSON.stringify(payload)};
  };
  const http={instance:{post:async(url,body)=>roleResponse(body.userID)}};
  const permissionService=new PermissionService({}, {createForUser:data=>({can:role=>data.roles.includes(role)})},
    {post:async(url,body)=>roleResponse(body.userID)},context);
  const authz=new AuthZPaasGuard(new Reflector(),permissionService,{trace:async(name,fn)=>fn({setAttributes(){},setAttribute(){}})});
  const guard=new EmployeeIdentityGuard(access,context,http,db);
  const fixtureFiles=[];
  const files={upload:async(buffer,options)=>{fixtureFiles.push(options.filePath);return {id:'file',filePath:options.filePath,bucketID:'isolated'};},
    createSignedUrl:async p=>'https://files.invalid/'+encodeURIComponent(p)+'?signed=isolated'};
  const fileAccess=new EmployeeFileAccess(files,
    {requireWorker:async(id,user)=>{if(id!==first||user!=='platform-one')throw new common.ForbiddenException('非本人');}},
    {},{}, {getTicketOrThrow:async id=>({id,currentNode:'construction',status:'in_progress'})});
  class TaskController{
    get(req){return {userId:req.userContext.userId,roles:req.userContext.roles};}
    other(req){if(req.userContext.userId!=='platform-one')throw new common.ForbiddenException('仅本人');return {ok:true};}
    context(req){return {canManage:!!req.userContext.roles?.some(role=>['aiservice_admin','delivery_manager'].includes(role))};}
  }
  common.Controller(['api/delivery-migrated/mobile-work','openapi/employee/delivery-migrated/mobile-work'])(TaskController);core.NeedLogin()(TaskController);
  for(const [name,route] of [['get',''],['other','other']]){
    common.Get(route)(TaskController.prototype,name,Object.getOwnPropertyDescriptor(TaskController.prototype,name));
    common.Req()(TaskController.prototype,name,0);
  }
  common.Get('context')(TaskController.prototype,'context',Object.getOwnPropertyDescriptor(TaskController.prototype,'context'));
  common.Req()(TaskController.prototype,'context',0);
  class ManageController{
    list(req){if(!req.userContext.roles?.some(role=>['aiservice_admin','delivery_manager'].includes(role)))throw new common.ForbiddenException('请通过我的工单查询本人任务');return {roles:req.userContext.roles};}
    detail(req){if(!req.userContext.roles?.some(role=>['aiservice_admin','delivery_manager'].includes(role)))throw new common.ForbiddenException('请通过我的工单查看本人任务');return {roles:req.userContext.roles};}
    save(){return {saved:true};}
  }
  common.Controller(['api/delivery-migrated/tickets','openapi/employee/delivery-migrated/tickets'])(ManageController);
  core.NeedLogin()(ManageController);
  common.Get()(ManageController.prototype,'list',Object.getOwnPropertyDescriptor(ManageController.prototype,'list'));
  common.Req()(ManageController.prototype,'list',0);
  common.Get(':id')(ManageController.prototype,'detail',Object.getOwnPropertyDescriptor(ManageController.prototype,'detail'));
  common.Req()(ManageController.prototype,'detail',0);
  common.Post(':id/info')(ManageController.prototype,'save',Object.getOwnPropertyDescriptor(ManageController.prototype,'save'));
  core.CanRole(['aiservice_admin','delivery_manager'])(ManageController.prototype,'save',Object.getOwnPropertyDescriptor(ManageController.prototype,'save'));
  class FieldsController{
    read(){return {fields:true};}
    save(){return {saved:true};}
  }
  common.Controller(['api/delivery-migrated/delivery','openapi/employee/delivery-migrated/delivery'])(FieldsController);
  core.NeedLogin()(FieldsController);
  for(const [name,method] of [['read',common.Get],['save',common.Put]]){
    method('tickets/:id/fields')(FieldsController.prototype,name,Object.getOwnPropertyDescriptor(FieldsController.prototype,name));
    core.CanRole(['aiservice_admin','delivery_manager'])(FieldsController.prototype,name,Object.getOwnPropertyDescriptor(FieldsController.prototype,name));
  }
  class Child{}
  common.Module({providers:[{provide:APP_GUARD,useValue:new core.AuthNPaasGuard(new Reflector())},{provide:APP_GUARD,useValue:authz}]})(Child);
  class Root{}
  common.Module({imports:[Child],controllers:[EmployeeAuthController,EmployeeFilesController,TaskController,ManageController,FieldsController],providers:[
    {provide:EmployeeAuthService,useValue:access},{provide:EmployeeFileAccess,useValue:fileAccess},
    {provide:APP_GUARD,useValue:guard}
  ]})(Root);
  const app=await NestFactory.create(Root,{logger:false});
  app.use((req,res,next)=>{
    req.cookies=Object.fromEntries((req.headers.cookie||'').split(';').filter(Boolean).map(part=>{
      const i=part.indexOf('=');return [part.slice(0,i).trim(),part.slice(i+1)];
    }));
    req.userContext=req.headers['x-isolated-system']==='yes'?{userId:'api-owner',roles:['aiservice_admin'],isSystemAccount:true,appId:'app_17jva2s4uvj'}:
      req.headers['x-isolated-native']?{userId:'platform-native',appId:'app_17jva2s4uvj'}:
      req.headers['x-isolated-feishu']==='one'?{userId:'platform-one',roles:['delivery_manager'],appId:'app_17jva2s4uvj'}:
      req.headers['x-isolated-feishu']==='guest'?{userId:'platform-guest',roles:[],appId:'app_17jva2s4uvj'}:{appId:'app_17jva2s4uvj'};
    next();
  });
  await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  const origin='https://m9odojouw5.feishuapp.com';
  const request=async(route,body,cookie,extra={})=>{
    const {method=body===undefined?'GET':'POST',...headers}=extra;
    const r=await fetch(base+route,{method,headers:{
      ...body===undefined?{}:{'content-type':'application/json',origin},...cookie?{cookie}:{},...headers
    },...body===undefined?{}:{body:JSON.stringify(body)}});
    return {status:r.status,body:await r.json(),cookie:r.headers.get('set-cookie')};
  };
  try{
    await t.test('匿名业务接口拒绝，飞书实际上下文继续可用',async()=>{
      assert.equal((await request('/api/delivery-migrated/mobile-work')).status,401);
      assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,null,{'x-isolated-feishu':'one','user-agent':'Lark/7.0'})).body.userId,'platform-one');
      assert.equal((await request('/api/employee-auth/session?mode=sms',undefined,null,{'x-isolated-feishu':'one'})).body.authenticated,false);
      assert.equal((await request('/openapi/employee/delivery-migrated/mobile-work',undefined,null,{'x-isolated-system':'yes'})).status,401);
      assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,null,{'x-isolated-feishu':'guest','user-agent':'Lark/7.0'})).body.userId,'platform-guest',
        '原生平台会话继续由原控制器检查客户凭据、审核群和本人权限');
      assert.equal((await request('/openapi/employee/delivery-migrated/mobile-work',undefined,null,{'x-isolated-feishu':'guest'})).status,401);
    });
    await t.test('原生管理员角色缺失时按平台补查，已有角色不重复，普通成员与查询失败关闭',async()=>{
      const native={'x-isolated-native':'yes','user-agent':'Lark/7.0'};
      nativeRole='aiservice_admin';
      let start=roleCalls.length;
      const contextResult=await request('/api/delivery-migrated/mobile-work/context',undefined,null,native);
      assert.equal(contextResult.status,200);assert.equal(contextResult.body.canManage,true,'未分配旧链接依赖该上下文进入管理详情');
      assert.equal((await request('/api/delivery-migrated/tickets',undefined,null,native)).status,200);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned',undefined,null,native)).status,200);
      const savedInfo=await request('/api/delivery-migrated/tickets/unassigned/info',{},null,native);
      assert.equal(savedInfo.status,201,JSON.stringify(savedInfo.body));
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',undefined,null,native)).status,200);
      const savedFields=await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',{},null,{...native,method:'PUT'});
      assert.equal(savedFields.status,200,JSON.stringify(savedFields.body));
      assert.equal(roleCalls.length-start,6,'上下文、列表、详情、两类保存及字段读取分别只查询一次');
      assert(roleCalls.slice(start).every(call=>call.userID==='platform-native'));
      start=roleCalls.length;
      const existing={'x-isolated-feishu':'one','user-agent':'Lark/7.0'};
      assert.equal((await request('/api/delivery-migrated/mobile-work/context',undefined,null,existing)).body.canManage,true);
      assert.equal((await request('/api/delivery-migrated/tickets',undefined,null,existing)).status,200);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned',undefined,null,existing)).status,200);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned/info',{},null,existing)).status,201);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',undefined,null,existing)).status,200);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',{},null,{...existing,method:'PUT'})).status,200);
      assert.equal(roleCalls.length,start,'请求已有 roles 时不再查询平台');
      nativeRole='viewer';
      assert.equal((await request('/api/delivery-migrated/mobile-work/context',undefined,null,native)).body.canManage,false);
      assert.equal((await request('/api/delivery-migrated/tickets',undefined,null,native)).status,403);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned',undefined,null,native)).status,403);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned/info',{},null,native)).status,403);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',undefined,null,native)).status,403);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',{},null,{...native,method:'PUT'})).status,403);
      nativeRole='aiservice_admin';roleFailure=true;
      assert.equal((await request('/api/delivery-migrated/mobile-work/context',undefined,null,native)).status,503);
      assert.equal((await request('/api/delivery-migrated/tickets',undefined,null,native)).status,503);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned',undefined,null,native)).status,503);
      assert.equal((await request('/api/delivery-migrated/tickets/unassigned/info',{},null,native)).status,503);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',undefined,null,native)).status,503);
      assert.equal((await request('/api/delivery-migrated/delivery/tickets/unassigned/fields',{},null,{...native,method:'PUT'})).status,503);
      roleFailure=false;
    });
    let cookie;
    await t.test('发送、限流、错码、正确登录、真实守卫前置、权限继承',async()=>{
      assert.equal((await request('/api/employee-auth/send',{phone:'13800138000'})).status,201);
      assert.equal((await request('/api/employee-auth/send',{phone:'13800138000'})).status,429);
      assert.equal((await request('/api/employee-auth/login',{phone:'13800138000',code:'9999'})).status,401);
      const logged=await request('/api/employee-auth/login',{phone:'13800138000',code:'0123'});
      assert.equal(logged.status,201);assert.match(logged.cookie,/HttpOnly/);assert.match(logged.cookie,/Secure/);assert.match(logged.cookie,/SameSite=Lax/);
      cookie=logged.cookie.split(';')[0];
      const task=await request('/api/delivery-migrated/mobile-work',undefined,cookie);
      assert.equal(task.status,200);assert.equal(task.body.userId,'platform-one');assert.deepEqual(task.body.roles,['delivery_manager']);
      assert.equal((await request('/api/employee-auth/session?mode=sms',undefined,cookie)).body.authenticated,true);
      assert(context.history.some(entry=>entry.userId==='platform-one'&&entry.internalToken===undefined));
      assert.equal((await request('/api/employee-auth/login',{phone:'13800138000',code:'0123'})).status,401);
    });
    await t.test('篡改、资料变化、停用、权限读取失败都拒绝',async()=>{
      assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,cookie+'x')).status,401);
      people[0].phone='13800138001';assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,cookie)).status,401);people[0].phone='13800138000';
      people[0].status='inactive';assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,cookie)).status,401);people[0].status='active';
      roleFailure=true;assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,cookie)).status,503);roleFailure=false;
      unavailable=true;assert.equal((await request('/api/delivery-migrated/mobile-work',undefined,cookie)).status,503);unavailable=false;
    });
    await t.test('未绑定飞书的正式人员可用独立身份，不能办理他人任务',async()=>{
      cooling=false;await request('/api/employee-auth/send',{phone:'13900139000'});
      const logged=await request('/api/employee-auth/login',{phone:'13900139000',code:'0123'});
      const ext=logged.cookie.split(';')[0];
      const task=await request('/api/delivery-migrated/mobile-work',undefined,ext);
      assert.equal(task.status,200);assert.equal(task.body.userId,actors.employeeSubject(second));assert.deepEqual(task.body.roles,[]);
      assert.equal((await request('/api/delivery-migrated/mobile-work/other',undefined,ext)).status,403);
      const bridge=await request('/openapi/employee/delivery-migrated/mobile-work',undefined,null,{
        'x-isolated-system':'yes','x-aiservice-employee-session':ext.slice(ext.indexOf('=')+1)
      });
      assert.equal(bridge.status,200);assert.equal(bridge.body.userId,actors.employeeSubject(second));
      assert.deepEqual(bridge.body.roles,[],'网关API key的管理员权限不能变成短信用户权限');
    });
    await t.test('错误Origin拒绝，退出清除独立cookie',async()=>{
      assert.equal((await request('/api/employee-auth/send',{phone:'13800138000'},null,{origin:'https://other.invalid'})).status,400);
      const loggedOut=await request('/api/employee-auth/logout',{},cookie);
      assert.equal(loggedOut.body.authenticated,false);assert.match(loggedOut.cookie,new RegExp(EMPLOYEE_COOKIE+'=;'));
    });
    await t.test('附件授权与越权路径拒绝',async()=>{
      const req={userContext:{userId:'platform-one',roles:[]}};
      await fileAccess.upload('construction/'+first+'/photo.png',{buffer:Buffer.from('test'),originalname:'photo.png',mimetype:'image/png',size:4},req);
      assert.equal(fixtureFiles.length,1);
      await assert.rejects(fileAccess.upload('construction/'+second+'/photo.png',{buffer:Buffer.from('test'),originalname:'photo.png',mimetype:'image/png',size:4},req));
      await assert.rejects(fileAccess.upload('construction/'+first+'/../photo.png',{buffer:Buffer.from('test')},req));
      assert.equal(fixtureFiles.length,1);
      assert.equal(await fileAccess.signedResponseFile('construction/'+second+'/photo.png',{...req,params:{id:first}}),null);
    });
  }finally{
    await app.close();
    for(const [name,value]of Object.entries({'AISERVICE_EMPLOYEE_LOGIN_ENABLED':before.enabled,'AISERVICE_CUSTOMER_SESSION_SECRET':before.secret}))
      if(value===undefined)delete process.env[name];else process.env[name]=value;
  }
});
