require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict'),Module=require('node:module');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=require('path').resolve(__dirname,'../dist/shared',name.slice(8));return resolve.call(this,name,parent,...rest);};
const {DeliverySurveyApprovalService,approvalLink}=require('../dist/server/modules/delivery/survey-approval.service.js');
const link='https://applink.feishu.cn/client/mini_program/open?appId=cli_fixture&mode=appCenter&path_pc=pc/pages/in-process/index?instanceId=123&source=bitable&path=pages/detail/index?instanceId=123&source=bitable';
const order=(id='recOrder',op='recOpportunity',no='AKE-EXACT')=>({record_id:id,fields:{'ERP单据号':no,'商机':[{id:op}]}});
const opportunity=(id='recOpportunity',code='SJ-EXACT')=>({record_id:id,fields:{'商机名称':'同一项目商机','商机编号':code}});
const approval=(id='recApproval',code='SJ-EXACT')=>({record_id:id,fields:{'申请编号':'[KC-TEST]('+link+')','申请状态':'已通过','审批流程':'勘察审批','商机名称':'同一项目商机','商机编号':code}});
function fixture({orders=[order()],opportunities=[opportunity()],approvals=[approval()],global=opportunities}={}){
 const calls=[];const base={
  search:async(key,fields,filter,cursor)=>{calls.push({key,fields,filter,cursor});return{items:key==='crmOrders'?orders:key==='crmOpportunities'?global:approvals,has_more:false};},
  batchGet:async(key,ids)=>{calls.push({key,ids});return opportunities;},
 };return {calls,base,service:new DeliverySurveyApprovalService(null,base)};
}
test('申请编号原始Markdown/富文本链接完整保留，拒绝脚本、外域、账号及伪装域名',()=>{
 assert.deepEqual(approvalLink('[KC-TEST]('+link+')'),{label:'KC-TEST',url:link});
 assert.deepEqual(approvalLink([{text:'KC-TEST',link}]),{label:'KC-TEST',url:link});
 for(const url of ['javascript:alert(1)','http://applink.feishu.cn/a','https://feishu.cn.evil.test/a','https://evil.test/a','https://user@applink.feishu.cn/a','KC-123'])assert.equal(approvalLink(url).url,null,url);
});
test('合同严格等于ERP单据号→关联记录ID读取商机→按商机编号精确匹配审批',async()=>{
 const f=fixture({orders:[order(),order('recDuplicate'),order('recWrong','recOther','AKE-EXACT-OTHER')]});
 const r=await f.service.lookup('AKE-EXACT');assert.equal(r.state,'matched');assert.equal(r.approvals.length,1);assert.equal(r.approvals[0].url,link);assert.equal(r.approvals[0].opportunityId,'recOpportunity');
 assert.deepEqual(f.calls[0].filter.conditions,[{field_name:'ERP单据号',operator:'is',value:['AKE-EXACT']}]);
 assert.deepEqual(f.calls[1].ids,['recOpportunity']);assert.deepEqual(f.calls[2].filter.conditions,[{field_name:'商机编号',operator:'is',value:['SJ-EXACT']}]);
});
test('审批商机编号必须精确对应CRM商机；缺失编号按无匹配处理',async()=>{
 const wrong=fixture({approvals:[approval('recWrong','SJ-OTHER')]});
 assert.equal((await wrong.service.lookup('AKE-EXACT')).state,'not_found');
 const missing=fixture({approvals:[approval('recMissing','')]});
 assert.equal((await missing.service.lookup('AKE-EXACT')).state,'not_found');
});
test('一商机多审批全部展示并按源recordId去重，不任取第一条',async()=>{
 const f=fixture({approvals:[approval('recA'),approval('recA'),{...approval('recB'),fields:{...approval('recB').fields,'申请编号':'[KC-SECOND]('+link.replaceAll('123','456')+')'}}]});
 const r=await f.service.lookup('AKE-EXACT');assert.equal(r.approvals.length,2);assert(new Set(r.approvals.map(a=>a.applicationNo)).size===2);
});
test('真实底表商机记录ID与历史业务编号均可精确匹配且合并去重',async()=>{
 const f=fixture({approvals:[approval('recNew','recOpportunity'),approval('recOld','SJ-EXACT')]});
 const result=await f.service.lookup('AKE-EXACT');
 assert.equal(result.state,'matched');
 assert.deepEqual(result.approvals.map(a=>a.recordId).sort(),['recNew','recOld']);
 assert(f.calls.some(c=>c.filter?.conditions?.[0]?.value?.[0]==='recOpportunity'));
});
test('同名商机编号不符或缺失不串单',async()=>{
 assert.equal((await fixture({approvals:[approval('recWrong','SJ-OTHER')]}).service.lookup('AKE-EXACT')).state,'not_found');
 const f=fixture({approvals:[approval('recAmbiguous','')],global:[opportunity(),opportunity('recOther','SJ-OTHER')]});
 const r=await f.service.lookup('AKE-EXACT');assert.equal(r.state,'not_found');assert.equal(r.approvals.length,0);
});
test('无订单、无商机、空审批与无链接分别如实展示，不生成替代审批',async()=>{
 assert.equal((await fixture({orders:[]}).service.lookup('AKE')).state,'order_not_found');
 assert.equal((await fixture({orders:[{...order(),fields:{'ERP单据号':'AKE-EXACT','商机':[]}}]}).service.lookup('AKE-EXACT')).state,'opportunity_missing');
 assert.equal((await fixture({approvals:[]}).service.lookup('AKE-EXACT')).state,'not_found');
 const a=approval();a.fields['申请编号']='KC-NO-LINK';const r=await fixture({approvals:[a]}).service.lookup('AKE-EXACT');assert.equal(r.state,'matched');assert.equal(r.approvals[0].url,null);
});
test('完整读完分页，重复游标拒绝部分结果；权限失败不缓存成空数据',async()=>{
 const f=fixture();let calls=0;f.base.search=async(key,fields,filter,cursor)=>key==='crmOrders'?(cursor?{items:[order('recSecond')],has_more:false}:{items:[],has_more:true,page_token:'next'}):{items:[approval()],has_more:false};
 assert.equal((await f.service.lookup('AKE-EXACT')).state,'matched');
 const g=fixture();g.base.search=async()=>({items:[order()],has_more:true,page_token:'same'});assert.equal((await g.service.lookup('AKE-EXACT')).state,'unavailable');
 const h=fixture();h.base.search=async()=>{calls++;throw Error('交付基础资料读取失败（飞书错误码 1254302）');};
 const r=await h.service.lookup('AKE');assert.equal(r.state,'unavailable');assert.match(r.message,/高级权限/);await h.service.lookup('AKE');assert.equal(calls,2);
});
