const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,completed,now}=require('../scripts/check-debugging-inspection-service.cjs');

test('调试客户评价二维码在回单前即可生成并支持无限制提交评价',async()=>{
 const f=fixture({needConstruction:false,state:{appointmentAt:now}});
 const token=await f.service.ensureCustomerToken(f.row.id,'worker');
 assert.equal(typeof token,'string');
 assert.equal(token,f.state.customerToken);
 assert.equal(f.row.deliveryRevision,0);
 const view=await f.service.customerView(f.row.id,token);
 assert.equal(view.ready,true);
 assert.equal(view.receivedAt,null);
 assert.equal(view.includesAcceptance,false);
 const saved=await f.service.confirmCustomer(f.row.id,token,
  {contactName:'客户张',contactPhone:'13800000000',qualityRating:5,comment:'调试到位'},
  {userId:'customer',submitterAccount:'acct',submitterPhone:'13800000000',submitterLoginProvider:'wechat'});
 assert.ok(saved.receivedAt);
 assert.equal(saved.evaluation.contactName,'客户张');
 assert.equal(saved.evaluation.comment,'调试到位');
 assert.equal(saved.evaluation.submitterAccount,'acct');
 assert.equal(saved.evaluation.acceptanceNormal,'');
 assert.equal(f.state.done.includes('acceptance'),true);
 assert.equal(f.row.status,'pending_debugging');
 const snapshots=f.snapshots.length;
 await f.service.confirmCustomer(f.row.id,token,{contactName:'改名'},{userId:'customer'});
 assert.equal(f.snapshots.length,snapshots);
 assert.equal(f.state.customerEvaluation.contactName,'客户张');
});

test('提前提交评价后回单自动推进审核或验收，退回后可重新评价',async()=>{
 for(const external of [true,false]){
  const f=fixture({needConstruction:false,state:completed(),debugMode:'onsite',executionStaffType:external?'provider_engineer':'internal_engineer'});
  const token=await f.service.ensureCustomerToken(f.row.id,'worker');
  const early=await f.service.confirmCustomer(f.row.id,token,{contactName:'提前客户'},{userId:'customer'});
  assert.ok(early.receivedAt);
  assert.equal(f.row.status,'pending_debugging');
  await f.send({action:'receipt'});
  assert.equal(f.row.status,external?'pending_internal_acceptance':'pending_acceptance');
  if(external){
   await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:false,note:'补充资料'},'reviewer',true,true);
   assert.equal(f.row.status,'pending_debugging');
   assert.equal(f.state.customerAt,null);
   assert.equal(f.state.customerEvaluation,null);
   await f.service.confirmCustomer(f.row.id,token,{contactName:'再次客户'},{userId:'customer'});
   assert.equal(f.row.status,'pending_debugging');
   await f.send({action:'receipt'});
   assert.equal(f.row.status,'pending_internal_acceptance');
   await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:true,note:''},'reviewer',true,true);
  }
  assert.equal(f.row.currentNode,'acceptance');
 }
});
