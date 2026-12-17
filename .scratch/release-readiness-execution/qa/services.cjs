const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {fixture,completed}=require('../../../scripts/check-debugging-inspection-service.cjs');
const {fixture:acceptanceFixture,id}=require('./acceptance-fixture.cjs');
let checks=0;
function equal(actual,expected){assert.deepEqual(actual,expected);checks++;}
async function rejects(action,pattern){await assert.rejects(action,pattern);checks++;}
(async()=>{
  const f=fixture({needConstruction:false,state:{...completed(),customerToken:'fixed-token'},executionStaffType:'provider_engineer'});
  const read=()=>f.service.customer(f.row.id,'fixed-token');
  equal((await read()).ready,false);
  await rejects(f.service.customer(f.row.id,'invalid'),/无效/);
  await rejects(f.service.customer(f.row.id,'fixed-token','customer'),/当前不可提交/);
  await f.send({action:'receipt'});
  equal((await read()).ready,true);
  await f.service.customer(f.row.id,'fixed-token','customer');
  const received=(await read()).receivedAt;
  equal(typeof received,'string');
  equal((await read()).ready,false);
  await f.service.customer(f.row.id,'fixed-token','customer');
  equal((await read()).receivedAt,received);
  await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:false,note:'补齐资料'},'reviewer',true);
  equal(f.state.customerToken,'fixed-token');
  equal((await read()).receivedAt,null);
  equal((await read()).ready,false);
  await rejects(f.service.customer(f.row.id,'fixed-token','customer'),/当前不可提交/);
  await f.send({action:'receipt'});
  equal(f.state.customerToken,'fixed-token');
  equal((await read()).ready,true);
  await f.service.customer(f.row.id,'fixed-token','customer');
  await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:true,note:''},'reviewer',true);
  equal((await read()).ready,false);
  equal(typeof (await read()).receivedAt,'string');

  for(const requirement of ['online','offline_customer']){
    const a=acceptanceFixture({requirement,node:'debugging',status:'pending_debugging'});
    const user='1879439246345450';
    const file={name:'验收文件.txt',url:'https://files.example.test/acceptance.txt',filePath:'delivery-acceptance/'+id+'/acceptance.txt'};
    const initial=await a.acceptance.get(id,user);
    equal(initial.started,false);equal(initial.canEdit,true);equal(initial.canSubmit,false);
    await rejects(a.acceptance.get(id,'other'),/指定验收人员/);
    await rejects(a.acceptance.command(id,{action:'submit',revision:0,files:[file],note:'提前准备'},user),/尚未进入验收/);
    const saved=await a.acceptance.command(id,{action:'save',revision:0,files:[file],note:'提前准备'},user);
    equal(saved.revision,1);equal(saved.files,[file]);equal(saved.note,'提前准备');
    equal(a.row.status,'pending_debugging');equal(a.row.currentNode,'debugging');
    await rejects(a.acceptance.command(id,{action:'save',revision:0,files:[],note:'过期覆盖'},user),/已更新/);
    equal((await a.acceptance.get(id,user)).note,'提前准备');
    equal((await a.acceptance.get(id,'manager',true)).canEdit,false);
    await a.acceptance.enqueue(a.db,id,await a.acceptance.plan(id),'isolated-transition');
    a.row.currentNode='acceptance';a.row.status='pending_acceptance';
    const started=await a.acceptance.get(id,user);
    equal(started.started,true);equal(started.files,[file]);equal(started.note,'提前准备');equal(started.canSubmit,true);
    const result=await a.acceptance.command(id,{action:'submit',revision:started.revision,files:started.files,note:started.note},user);
    equal(result.state,'complete');equal(a.row.status,'completed');
    const repeat=await a.acceptance.command(id,{action:'submit',revision:started.revision,files:started.files,note:started.note},user);
    equal(repeat.state,'complete');
  }
  const result={passed:true,checks,boundary:'real-acceptance-and-debugging-services-in-isolated-memory'};
  fs.writeFileSync(path.join(__dirname,'service-result.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
})().catch(error=>{console.error(error);process.exitCode=1;});
