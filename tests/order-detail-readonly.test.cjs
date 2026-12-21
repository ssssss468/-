require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module'),path=require('node:path');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){
 if(name.startsWith('@shared/'))name=path.resolve(__dirname,'../dist/shared',name.slice(8));
 return resolve.call(this,name,parent,...rest);
};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const {readDeliveryFieldValues}=require('../dist/shared/delivery-source/delivery-fields');
const {buildDeliveryReadonlyDetails,detailDate,detailLink}=require('../dist/shared/delivery-source/readonly-details');
const {relatedSurveyApprovalDetail,relatedSurveyApprovalItems}=require('../dist/shared/delivery-source/survey-approvals');
const {DeliveryFieldsService}=require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service');
const {ProjectAssociationService}=require('../dist/server/modules/delivery/project-association.service');
const ticketId='11111111-1111-4111-8111-111111111111';
function fixture(salesName='',people=[{id:'manager',name:'本人',platformUserId:'1879439246345450'}]){
 const values=readDeliveryFieldValues({province:'广东省',city:'深圳市',district:'南山区',town:'粤海街道',longitude:113,latitude:22,
  serviceAddress:'本单地址原文',parkingContact:'长联系人【测试勿施工】',parkingContactPhone:'测试单，请勿联系客户',operatorInfo:'本单运营方',
  plannedConstructionStart:'2026-12-16T01:30:00Z',plannedConstructionEnd:'2026-12-17T02:30:00Z',orderNo:'ORDER-1',
  constructionProjectList:'交底文件.pdf',constructionProjectListUrl:'https://example.com/brief.pdf',
  constructionChecklistUrl:'https://example.com/list.pdf',subsystemIds:['base:recOnly1'],
  manualSource:{salesUserId:'1879439246345450',salesName,acceptanceRequirement:'offline_customer',
   materialOrderNo:'ORDER-1',materialRows:[{serviceMaterialCode:'MATERIAL-01',materialList:'控制器2台\n线材100米'}]}});
 const row={id:ticketId,ticketNo:'SC-TEST',title:'单据标题',ticketType:'delivery',status:'pending_acceptance',currentNode:'acceptance',
  deliveryRevision:2,projectId:'project',contractId:'contract',createdAt:new Date('2026-12-16T00:00:00Z'),deliveryFields:values,
  needConstruction:false,dispatchMode:'none',contactName:'历史联系人',contactPhone:'历史电话',serviceAddress:'历史地址'};
 const c={id:'contract',docNo:'DOC-TEST',title:'合同名称',orderNo:'ORDER-1',deliverySource:values.manualSource};
 const data={dly_ticket:[row],dly_contract:[c],dly_staff:people};
 const dialect=new PgDialect();
 const db={select:projection=>({from:table=>{
  let predicate,limit=Infinity;
  const result=()=>data[getTableName(table)].filter(item=>{
   if(!predicate)return true;
   const query=dialect.sqlToQuery(predicate);
   return [...query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)].every(m=>{
    const prop=m[1].replace(/_([a-z])/g,(_,letter)=>letter.toUpperCase());
    return item[prop]===query.params[+m[2]-1];
   });
  }).slice(0,limit).map(item=>projection?Object.fromEntries(Object.entries(projection).map(([key,col])=>[key,item[col.name.replace(/_([a-z])/g,(_,l)=>l.toUpperCase())]])):item);
  const chain={where:p=>(predicate=p,chain),limit:n=>(limit=n,chain),then:(yes,no)=>Promise.resolve(result()).then(yes,no)};
  return chain;
 }}),update(){throw Error('只读详情不得写业务数据')},insert(){throw Error('只读详情不得写日志或通知')}};
 const service=new DeliveryFieldsService(db,{},undefined,undefined,undefined,{
  selected:async()=>[{id:'base:recOnly1',name:'正式子系统',parkcode:'PARK-CURRENT',sourceParkcode:'OLD-NOT-USE'}],
  projectReference:()=> 'recProject',
 });
 service.context=async()=>({row,sourceContract:c,projectId:'project',project:{name:'项目名称',address:'项目主档其他地址'}});
 service.resolveManager=async()=>({staffId:'manager'});
 return {service,db,row,values,c};
}
const rows=details=>Object.fromEntries(details.sections.flatMap(s=>s.fields.map(f=>[f.key,f])));
test('真实字段服务输出统一姓名、摘要、联系人和正式子系统，读取零写入',async()=>{
 const f=fixture(),before=structuredClone(f.row),doc=await f.service.get(ticketId),fields=rows(doc.readonlyDetails);
 assert.equal(fields.ticketNo.value,'SC-TEST');assert.equal(fields.salesName.value,'本人');
 assert.equal(fields.contractNo.value,'DOC-TEST');assert.equal(fields.contractName.value,'合同名称');
 assert.equal(fields.parkingContact.value,'长联系人【测试勿施工】');
 assert.equal(fields.parkingContactPhone.value,'测试单，请勿联系客户');
 assert.equal(fields.serviceAddress.value,'本单地址原文');
 assert.equal(fields.plannedConstructionStart,undefined);
 assert.equal(fields.constructionChecklist,undefined);
 assert.equal(fields.debugBriefing,undefined);
 const applicable=buildDeliveryReadonlyDetails({...doc,needConstruction:true,debugMode:'onsite'});
 assert.equal(rows(applicable).plannedConstructionStart.value,'2026-12-16 09:30');
 assert.match(fields.subsystems.items[0].text,/正式ParkCode：PARK-CURRENT/);
 assert.match(fields.subsystems.items[0].text,/来源ParkCode（待核实）：OLD-NOT-USE/);
 assert.deepEqual(doc.readonlyDetails.materialRows,[{serviceMaterialCode:'MATERIAL-01',materialList:'控制器2台\n线材100米'}]);
 assert.deepEqual(f.row,before);
 assert(!Object.values(fields).some(f=>f.label==='经纬度'));
});
test('来源姓名优先；明确平台ID无匹配或多匹配不得猜姓名或展示裸ID',async()=>{
 for(const [name,people,expected] of [
  ['合同真实销售员',[],'合同真实销售员'],['',[],'—'],
  ['', [{id:'manager',name:'A',platformUserId:'1879439246345450'},{id:'duplicate',name:'B',platformUserId:'1879439246345450'}],'—'],
 ]){
  const f=fixture(name,people),doc=await f.service.get(ticketId);
  assert.equal(rows(doc.readonlyDetails).salesName.value,expected);
 }
});
test('平台销售账号无需服务人员档案即可解析，目录失败不会显示裸ID',async()=>{
 const f=fixture('',[]);
 f.service.accounts={listUsersByIds:async ids=>{assert.deepEqual(ids,['1879439246345450']);return [{miaodaUserID:ids[0],name:{zh_cn:'平台销售员'}}]}};
 assert.equal(rows((await f.service.get(ticketId)).readonlyDetails).salesName.value,'平台销售员');
 f.service.accounts={listUsersByIds:async()=>{throw Error('directory unavailable')}};
 assert.equal(rows((await f.service.get(ticketId)).readonlyDetails).salesName.value,'姓名暂不可用');
});
test('项目导航及来源码线索保留，不把未核实来源码当正式码',async()=>{
 const f=fixture(),doc=await f.service.get(ticketId);
 assert.equal(rows(doc.readonlyDetails).projectName.items[0].route,'/delivery/projects/project');
 doc.subsystems=[{id:'base:recSourceOnly',name:'仅来源码',parkcode:null,sourceParkcode:'SOURCE-ONLY'}];
 const item=rows(buildDeliveryReadonlyDetails(doc)).subsystems.items[0];
 assert.match(item.text,/正式ParkCode：未取得/);
 assert.match(item.text,/来源ParkCode（待核实）：SOURCE-ONLY/);
});
test('共同详情状态沿用已有调试就绪只读投影，终态保持原值',async()=>{
 const f=fixture();f.row.currentNode='debugging';f.row.status='pending_debugging';
 f.service.readiness={inspect:async()=>({protected:false,status:'pending_debug_approval'})};
 assert.match(rows((await f.service.get(ticketId)).readonlyDetails).status.value,/审批/);
 f.row.status='completed';f.service.readiness={inspect:async()=>({protected:true,status:'pending_debug_approval'})};
 assert.equal(rows((await f.service.get(ticketId)).readonlyDetails).status.value,'已完成');
});
test('服务信息顺序、空值及无需分支一致，不显示项目主档地址',async()=>{
 const f=fixture(),doc=await f.service.get(ticketId);
 doc.values=readDeliveryFieldValues({});doc.projectId=null;doc.projectName=null;doc.needConstruction=false;doc.debugMode='none';doc.materialRows=[];doc.subsystems=[];
 const result=buildDeliveryReadonlyDetails(doc),fields=rows(result);
 assert.deepEqual(result.sections.find(s=>s.key==='service').fields.map(f=>f.label),['服务地址','项目负责人','运营/使用方','现场联系人','现场联系人联系方式']);
 assert.equal(fields.serviceAddress.value,'—');assert.equal(fields.projectName.value,'尚未关联项目');
 assert.equal(fields.constructionRequirement.value,'无需施工');assert.equal(fields.debugBriefing,undefined);
 assert.equal(fields.plannedConstructionEnd,undefined);
});
test('资料只允许http(s)，非法时间/非web协议不会生成有效链接',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,test','file:///C:/secret','//evil.test'])assert.equal(detailLink(url),undefined);
 assert.equal(detailDate('not-a-date'),'—');
 assert.equal(detailDate('2026-12-16T23:59:00Z'),'2026-12-17 07:59');
 assert.equal(detailLink('https://example.com/a.pdf'),'https://example.com/a.pdf');
});
test('关联勘察单投影显示多记录，无链接不生成伪链接',async()=>{
 const link='https://applink.feishu.cn/client/mini_program/open?instanceId=abc';
 const result={contractNo:'DOC-TEST',state:'matched',message:'',approvals:[
  {recordId:'recA',applicationNo:'KC-001',url:link,flowName:'勘察审批',status:'已通过',opportunityId:'recOpportunity',opportunityName:'项目商机',opportunityNo:'SJ-1'},
  {recordId:'recB',applicationNo:'KC-002',url:null,flowName:'勘察审批',status:'审批中',opportunityId:'recOpportunity',opportunityName:'项目商机',opportunityNo:'SJ-1'},
 ]};
 assert.equal(relatedSurveyApprovalDetail(result),'KC-001、KC-002');
 assert.deepEqual(relatedSurveyApprovalItems(result),[
  {text:'KC-001 · 已通过 · 勘察审批',url:link},
  {text:'KC-002 · 审批中 · 勘察审批',url:undefined},
 ]);
 const f=fixture();
 const doc=await f.service.get(ticketId);
 assert.equal('relatedSurvey' in rows(buildDeliveryReadonlyDetails({...doc, readonlyDetails:undefined})),false);
 assert.equal('relatedSurvey' in rows(doc.readonlyDetails),false);
 const empty={...result,state:'not_found',approvals:[]};
 const projected=buildDeliveryReadonlyDetails({...doc, readonlyDetails:undefined},{},{surveyApproval:empty});
 assert.equal(rows(projected).relatedSurvey.value,'暂无关联勘察单');
 assert.equal(rows(projected).relatedSurvey.items,undefined);
});
test('项目关联授权先于整单投影，拒绝后不读字段；管理员/任务成员仍读相同模型',async()=>{
 const f=fixture(),doc=await f.service.get(ticketId);let calls=0;
 const service=new ProjectAssociationService(f.db,{}, {},{}, {},{}, {},{},{get:async()=>{calls++;return doc}});
 service.job=async()=>({state:'complete'});service.member=async()=>false;
 await assert.rejects(service.ticketView(ticketId,'other',[]),e=>e.getStatus()===403);assert.equal(calls,0);
 const admin=await service.ticketView(ticketId,'admin',['delivery_manager']);
 assert.deepEqual(admin.readonlyDetails,doc.readonlyDetails);
 service.member=async()=>true;
 const member=await service.ticketView(ticketId,'member',[]);
 assert.deepEqual(member.readonlyDetails,admin.readonlyDetails);assert.equal(calls,2);
});
