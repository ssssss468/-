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
  {resolved:'已解决',serviceAttitudeRating:5,serviceTimelinessRating:4,technicalLevelRating:5,clarityRating:4,comment:'调试到位',signatureData:'data:image/png;base64,fixture'},
  {userId:'customer',submitterAccount:'acct',submitterPhone:'13800000000',submitterLoginProvider:'wechat'});
 assert.ok(saved.receivedAt);
 assert.equal(saved.evaluation.resolved,'已解决');
 assert.equal(saved.evaluation.serviceAttitudeRating,5);
 assert.equal(saved.evaluation.serviceTimelinessRating,4);
 assert.equal(saved.evaluation.technicalLevelRating,5);
 assert.equal(saved.evaluation.clarityRating,4);
 assert.equal(saved.evaluation.comment,'调试到位');
 assert.equal(saved.evaluation.signatureData,'data:image/png;base64,fixture');
 assert.equal(saved.evaluation.submitterAccount,'acct');
 assert.equal(saved.evaluation.submitterPhone,'13800000000');
 assert.equal(saved.evaluation.submitterLoginProvider,'wechat');
 assert.equal(f.state.done.includes('acceptance'),true);
 assert.equal(f.row.status,'pending_debugging');
 const snapshots=f.snapshots.length;
 await f.service.confirmCustomer(f.row.id,token,{comment:'改名'},{userId:'customer'});
 assert.equal(f.snapshots.length,snapshots);
 assert.equal(f.state.customerEvaluation.comment,'调试到位');
});

test('提前提交评价后回单自动推进审核或验收，退回后可重新评价',async()=>{
 for(const external of [true,false]){
  const f=fixture({needConstruction:false,state:completed(),debugMode:'onsite',executionStaffType:external?'provider_engineer':'internal_engineer'});
  const token=await f.service.ensureCustomerToken(f.row.id,'worker');
  const early=await f.service.confirmCustomer(f.row.id,token,{comment:'提前评价'},{userId:'customer'});
  assert.ok(early.receivedAt);
  assert.equal(f.row.status,'pending_debugging');
  await f.send({action:'receipt'});
  assert.equal(f.row.status,external?'pending_internal_acceptance':'pending_acceptance');
  if(external){
   await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:false,note:'补充资料'},'reviewer',true,true);
   assert.equal(f.row.status,'pending_debugging');
   assert.equal(f.state.customerAt,null);
   assert.equal(f.state.customerEvaluation,null);
   await f.service.confirmCustomer(f.row.id,token,{resolved:'未解决',comment:'再次评价',serviceAttitudeRating:3},{userId:'customer'});
   assert.equal(f.row.status,'pending_debugging');
   await f.send({action:'receipt'});
   assert.equal(f.row.status,'pending_internal_acceptance');
   await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:true,note:''},'reviewer',true,true);
  }
  assert.equal(f.row.currentNode,'acceptance');
 }
});
