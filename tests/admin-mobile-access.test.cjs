require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const core=require('@lark-apaas/fullstack-nestjs-core');
const base=path.resolve(__dirname,'../server/modules/delivery/legacy/modules/ticket');
function controller(name){
 const file=path.join(base,name+'.ts'),m=new Module(file,module);m.paths=module.paths;
 m.require=id=>id.startsWith('.')?new Proxy({},{get:(_,key)=>class{static name=key;}}):require(id);
 m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,emitDecoratorMetadata:true}}).outputText,file);
 return m.exports;
}
test('管理列表与任意工单详情按真实管理角色授权且不注入本人过滤',async()=>{
 const {TicketController}=controller('ticket.controller');
 const calls=[],record={id:'unassigned-completed',status:'completed'};
 const service={listTickets:async query=>{calls.push(query);return{items:[record],total:1};},getTicketDetail:async id=>{calls.push(id);return record;}};
 const c=new TicketController(service),query={page:2,pageSize:25,keyword:'任意工单'};
 for(const role of ['aiservice_admin','delivery_manager']){
  const req={userContext:{userId:'group-user',roles:[role]}};
  assert.equal((await c.listTickets(query,req)).total,1);
  assert.strictEqual(calls.at(-1),query);
  assert.equal((await c.getTicket(record.id,req)).id,record.id);
 }
 const count=calls.length;
 for(const roles of [[],['viewer'],['group_admin'],['construction_worker']]){
  const req={userContext:{userId:'member',roles}};
  assert.throws(()=>c.listTickets(query,req),e=>e.getStatus()===403);
  assert.throws(()=>c.getTicket(record.id,req),e=>e.getStatus()===403);
 }
 assert.equal(calls.length,count);
});
test('所有交付字段读写与其他类型编辑共用既有管理员权限声明',()=>{
 const {DeliveryFieldsController}=controller('delivery-fields.controller');
 const {TicketFlowController}=controller('ticket-flow.controller');
 class RoleMarker{}core.CanRole(['aiservice_admin','delivery_manager'])(RoleMarker);
 const keys=Reflect.getMetadataKeys(RoleMarker),key=keys.find(k=>Reflect.getMetadata(k,RoleMarker)?.roles);
 assert(key,'actual platform role metadata exists');
 for(const handler of [DeliveryFieldsController.prototype.get,DeliveryFieldsController.prototype.save,TicketFlowController.prototype.updateInfo]){
  assert(handler,'expected real controller edit handler');
  assert.deepEqual(Reflect.getMetadata(key,handler),{roles:['aiservice_admin','delivery_manager']});
 }
});
test('真实字段保存服务允许编辑未派本人及终态工单，保留版本、日志及来源约束',async()=>{
 const resolve=Module._resolveFilename;
 Module._resolveFilename=function(name,parent,...rest){
  if(name.startsWith('@shared/'))name=path.resolve(__dirname,'../dist/shared',name.slice(8));
  return resolve.call(this,name,parent,...rest);
 };
 try{
  const {DeliveryFieldsService}=require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service.js');
  const {readDeliveryFieldValues}=require('../dist/shared/delivery-source/delivery-fields.js');
  const {PgDialect}=require('drizzle-orm/pg-core'),dialect=new PgDialect();
  for(const status of ['pending_project','pending_construction','completed','closed','cancelled']){
   const row={id:'11111111-1111-4111-8111-111111111111',ticketType:'delivery',status,currentNode:null,handlerStaffId:'another-person',deliveryRevision:7,deliveryFields:readDeliveryFieldValues({parkingContact:'原联系人',operatorInfo:'保留运营方'})};
   const logs=[],service=Object.create(DeliveryFieldsService.prototype);
   Object.assign(service,{
    context:async()=>({row}),
    get:async()=>({revision:row.deliveryRevision,values:structuredClone(row.deliveryFields)}),
    support:{writeLog:async(...args)=>logs.push(args)},
    db:{update:()=>({set:patch=>({where:condition=>({returning:async()=>{
     const query=dialect.sqlToQuery(condition);
     if(query.params.at(-1)!==row.deliveryRevision)return[];
     Object.assign(row,patch);return[{id:row.id}];
    }})})})},
   });
   const values={...row.deliveryFields,parkingContact:'管理员保存',operatorInfo:'试图覆盖来源'};
   const result=await service.save(row.id,{revision:7,values},'new-admin');
   assert.equal(result.revision,8);assert.equal(result.values.parkingContact,'管理员保存');
   assert.equal(result.values.operatorInfo,'保留运营方');assert.equal(row.status,status);
   assert.equal(row.updatedBy,'new-admin');assert.equal(logs.length,1);
   await assert.rejects(service.save(row.id,{revision:7,values:{...result.values,parkingContact:'过期保存'}},'new-admin'),e=>e.getStatus()===409);
   assert.equal(row.deliveryFields.parkingContact,'管理员保存');assert.equal(logs.length,1);
  }
 }finally{Module._resolveFilename=resolve;}
});
test('勘察与售后真实编辑服务允许终态保存，只改白名单字段并保留状态',async()=>{
 const resolve=Module._resolveFilename;
 Module._resolveFilename=function(name,parent,...rest){
  if(name.startsWith('@shared/'))name=path.resolve(__dirname,'../dist/shared',name.slice(8));
  return resolve.call(this,name,parent,...rest);
 };
 try{
  const {TicketFlowService}=require('../dist/server/modules/delivery/legacy/modules/ticket/ticket-flow.service.js');
  for(const ticketType of ['survey','aftersales'])for(const status of ['pending','completed','closed','cancelled']){
   const row={id:'11111111-1111-4111-8111-111111111111',ticketType,status,title:'原标题',contactName:'',contactPhone:'',province:'',city:'',district:'',serviceAddress:''};
   const logs=[];let saved;
   const service=Object.create(TicketFlowService.prototype);
   Object.assign(service,{support:{
    getTicketOrThrow:async()=>row,
    writeLog:async(...args)=>logs.push(args),
    getTicketDetail:async()=>row,
   },db:{update:()=>({set:values=>({where:async()=>{saved=values;Object.assign(row,values);}})})}});
   await service.updateInfo(row.id,{title:'管理员修改标题',contactName:'新联系人',contactPhone:'13800138000',province:'广东省',city:'佛山市',district:'禅城区',serviceAddress:'测试路1号'},'new-admin');
   assert.equal(row.status,status);assert.equal(row.title,'管理员修改标题');assert.equal(row.contactName,'新联系人');
   assert.equal(saved.status,undefined);assert.equal(logs.length,1);assert.equal(logs[0][3],'new-admin');
  }
 }finally{Module._resolveFilename=resolve;}
});
