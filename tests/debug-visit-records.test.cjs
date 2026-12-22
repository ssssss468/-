const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {fixture,now,debugFile,completed}=require('../scripts/check-debugging-inspection-service.cjs');
const point={longitude:113.1,latitude:23.2};
const draft={values:{},files:{}};
const save=(summary,values=draft)=>({action:'save',requestId:randomUUID(),summary,draft:values});
const make=()=>fixture({debugMode:'onsite',needConstruction:false,state:{appointmentAt:now}});

test('two trips retain four independent points, save snapshots, attachments, actor and task progress',async()=>{
 const f=make();
 await assert.rejects(f.send({action:'depart'}),/格式/);
 await f.send({action:'depart',...point});
 const visitId=f.state.pendingDeparture.visitId;
 await f.send({action:'sign',...point});assert.equal(f.state.visits[0].id,visitId);
 await assert.rejects(f.send({action:'return',...point}),/签退/);
 const values={values:{constructionResult:'合格',equipmentConsistent:'一致'},files:{debugInspection:[debugFile]}};
 const first={...save('A',values),revision:f.row.deliveryRevision};
 await f.send(first);await f.send(first);
 await assert.rejects(f.send({...first,draft}),/已使用/);
 await f.send({action:'task',task:'inspection',draft:values});
 await f.send(save('A2',values));
 await assert.rejects(f.send({...save('stale'),revision:first.revision}),/刷新/);
 await assert.rejects(f.send({action:'temporary',file:debugFile}),/格式/);
 await f.send({action:'temporary',file:debugFile,...point});
 await f.send({action:'return',visitId,...point});
 await assert.rejects(f.send({action:'return',visitId,...point}),/重复/);
 await f.send({action:'depart',...point});await f.send({action:'sign',...point});
 await f.send(save('B'));
 await f.send({action:'temporary',file:debugFile,...point});
 await assert.rejects(f.send({action:'return',visitId,...point}),/刷新/);
 await f.send({action:'return',...point});
 await f.send(first);
 const d=await f.get();assert.deepEqual(d.saves.map(r=>r.summary),['A','A2','B']);
 assert.deepEqual(d.saves.map(r=>r.visitId),[visitId,visitId,d.state.visits[1].id]);assert.notEqual(visitId,d.state.visits[1].id);
 assert.deepEqual(d.saves.map(r=>r.done),[[],['inspection'],[]]);assert.equal(d.saves[0].savedByUserId,'worker');
 assert.deepEqual(d.saves[0].draft.files.debugInspection,[debugFile]);assert.deepEqual(d.saves[2].draft.files,{});
 for(const v of d.state.visits){assert.equal(v.arrivalSource,'location');for(const p of [v.departure,v.checkout,v.returned]){assert.equal(p.longitude,point.longitude);assert.equal(p.source,'location');assert.ok(Date.parse(p.at));}assert.ok(v.departure.at<=v.at&&v.at<=v.checkout.at&&v.checkout.at<=v.returned.at);}
 assert.equal(d.status,'pending_debugging');assert.equal(d.state.receiptAt,null);
});
test('点击暂存保存本次完成情况并结束本次到访，下一次到访需重新填写四项时间',async()=>{
 const f=make();
 await f.send({action:'depart',...point});
 const firstId=f.state.pendingDeparture.visitId;
 await f.send({action:'sign',...point});
 assert.equal(f.state.visits[0].id,firstId);
 const saved=await f.send({...save('本次完成现场核查'),endVisit:true});
 const first=saved.state.visits[0];
 assert.equal(first.closedBySave,true);
 assert.ok(first.outAt);
 assert.equal(first.checkout,undefined);
 assert.equal(first.returned,undefined);
 assert.equal(saved.saves.length,1);
 assert.equal(saved.saves[0].visitId,firstId);
 assert.equal(saved.saves[0].summary,'本次完成现场核查');
 await assert.rejects(f.send({action:'checkout',...point,visitId:firstId}),/重新出发/);
 await assert.rejects(f.send({action:'return',...point,visitId:firstId}),/重新出发/);
 await f.send({action:'depart',...point});
 await f.send({action:'sign',...point});
 const secondId=f.state.visits[1].id;
 assert.notEqual(secondId,firstId);
 assert.equal(f.state.visits[1].closedBySave,undefined);
 assert.ok(f.state.visits[1].departure?.at);
 assert.ok(f.state.visits[1].at);
 assert.equal(f.state.visits[1].checkout,undefined);
 assert.equal(f.state.visits[1].returned,undefined);
 await f.send({action:'checkout',...point,visitId:secondId});
 await f.send({action:'return',...point,visitId:secondId});
 const next=await f.get();
 const second=next.state.visits[1];
 assert.ok(second.departure?.at<=second.at&&second.at<=second.checkout.at&&second.checkout.at<=second.returned.at);
 assert.equal(next.state.visits[0].closedBySave,true);
 assert.equal(next.saves.length,1);
});
test('仅出发未签到时暂存也会清空出发记录，下一次重新填写出发与到场时间',async()=>{
 const f=make();
 await f.send({action:'depart',...point});
 assert.ok(f.state.pendingDeparture?.point.at);
 await f.send({...save('仅出发后暂存'),endVisit:true});
 assert.equal(f.state.pendingDeparture,undefined);
 assert.equal(f.state.departedAt,null);
 await f.send({action:'depart',...point});
 assert.ok(f.state.pendingDeparture?.visitId);
 await f.send({action:'sign',...point});
 assert.equal(f.state.visits.length,1);
});

test('legacy saves show an empty explanation, a stable ordinal, and the actual then-current draft',async()=>{
 const f=fixture({needConstruction:false});await f.send({action:'save',draft});
 const old=f.snapshots[0];delete old.executionPayload.save;
 await f.send(save('修改后的说明'));const d=await f.get();
 assert.equal(d.saves[0].summary,'');assert.equal(d.saves[0].visitId,'visit-1');assert.equal(d.saves[1].visitId,'visit-1');
 assert.equal(d.state.visits[0].departure,undefined);
});
test('a regular temporary save with an empty explanation creates a visible history record',async()=>{
 const f=make(),body={action:'save',requestId:randomUUID(),summary:'',draft};
 const saved=await f.send(body);
 assert.equal(saved.saves.length,1);
 assert.equal(saved.saves[0].summary,'');
 assert.deepEqual(saved.saves[0].draft,draft);
 assert.ok(saved.saves[0].fields.files.some(field=>field.key==='debugInspection'));
 assert.ok(!saved.saves[0].fields.values.some(field=>field.key==='inconsistentNote'));
 const next=await f.send(save('',{values:{equipmentConsistent:'不一致'},files:{}}));
 assert.ok(next.saves[1].fields.values.some(field=>field.key==='inconsistentNote'));
 assert.deepEqual(next.saves[0],saved.saves[0]);
});
test('review return retains past saves; receipt only permits travel, reviewer and assistant cannot write',async()=>{
 const f=fixture({debugMode:'onsite',executionStaffType:'provider_engineer',needConstruction:false,state:completed()});
 const worker='11111111-1111-4111-8111-111111111111';
 f.fieldDoc.values.assistDebugStaffId='33333333-3333-4333-8333-333333333333';
 await f.send(save('退回前',f.state.draft));await f.send({action:'receipt'});
 await assert.rejects(f.send(save('越过锁定')),/只可查看/);
 await f.service.customer(f.row.id,f.state.customerToken,'customer');
 await f.service.command(f.row.id,{action:'review',revision:f.row.deliveryRevision,approve:false,note:'补充记录'},'reviewer',true);
 assert.deepEqual((await f.get('reviewer',true)).saves.map(s=>s.summary),['退回前']);
 assert.equal((await f.get('assistant')).canEdit,false);await assert.rejects(f.send(save('他人'),'assistant'),/仅本工单/);
 await assert.rejects(f.get('other'),/仅本工单/);assert.equal(f.state.visits[0].staffId,worker);
});

test('已有客户评价二维码时可跳过前置调试任务直接提交客户评价',async()=>{
 const f=fixture({debugMode:'onsite',needConstruction:false,state:{appointmentAt:now,customerToken:'prebuilt-token'}});
 const result=await f.service.customer(f.row.id,'prebuilt-token','customer');
 assert.ok(result.receivedAt);
 assert.ok(f.state.customerAt);
});

test('concurrent matching deliveries append once; two distinct saves on one revision preserve the winner',async()=>{
 const f=fixture({needConstruction:false}),command={...save('同次'),revision:0};
 await Promise.all([f.send(command),f.send(command)]);
 assert.equal((await f.get()).saves.length,1);
 const revision=f.row.deliveryRevision;
 const results=await Promise.allSettled([f.send({...save('甲'),revision}),f.send({...save('乙'),revision})]);
 assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
 assert.match(results.find(result=>result.status==='rejected').reason.message,/刷新/);
 assert.equal((await f.get()).saves.length,2);
});

test('old order-level return is attributed only to a provable visit',async()=>{
 const old=completed();const first=old.visits[0];
 const returnPunch={at:'2026-12-16T02:00:00Z',staffId:first.staffId,userId:'worker',...point};
 const original={...old,returnPunch};
 assert.deepEqual((await fixture({state:original}).get()).state.visits[0].returned,returnPunch);
 const f=fixture({state:{...original,visits:[first,{...first,at:'2026-12-17T01:00:00Z'}]}});
 assert.deepEqual((await f.get()).state.visits.map(v=>v.returned),[undefined,undefined]);
 f.snapshots.push({actionName:'回程打卡（回到驻点）',executionPayload:{debugging:original}});
 assert.deepEqual((await f.get()).state.visits.map(v=>v.returned),[returnPunch,undefined]);
});

test('final receipt locks draft but allows explicit located checkout and return with no new save',async()=>{
 const initial=completed();initial.visits[0].id='current';
 const f=fixture({state:initial,needConstruction:false});
 await f.send(save('回单前',f.state.draft));await f.send({action:'receipt'});
 const status=f.row.status;
 await assert.rejects(f.send(save('回单后')),/只可查看/);
 await assert.rejects(f.send({action:'return',...point}),/签退/);
 await f.send({action:'temporary',file:debugFile,...point});await f.send({action:'return',...point});
 const doc=await f.get();assert.equal(doc.status,status);assert.equal(doc.saves.length,1);assert.deepEqual(doc.state.draft,initial.draft);
});

const assistantId='33333333-3333-4333-8333-333333333333';
const record=(f,kind,user,data)=>f.service.visitRecord(f.row.id,kind,{revision:f.row.deliveryRevision,requestId:randomUUID(),visitId:'visit-1',...data},user);
test('manual missing punches preserve original facts, order across midnight and visit locks',async()=>{
 const f=fixture({needConstruction:false});
 const makeup=(point,actualAt,extra={},user='worker')=>record(f,'makeup',user,{point,actualAt,reason:'现场漏卡',...extra});
 const before='2026-12-14T23:55:00Z',after='2026-12-15T11:00:00Z';
 const original=structuredClone(f.state.visits[0]);const args={revision:0,requestId:randomUUID()};
 await Promise.all([makeup('departure',before,args),makeup('departure',before,args)]);
 assert.equal(f.state.visits[0].makeups.length,1);assert.equal(f.state.visits[0].at,original.at);
 await assert.rejects(makeup('departure',after),/顺序/);await assert.rejects(makeup('arrival',before),/已有/);
 await assert.rejects(makeup('checkout',after,{visitId:'wrong'}),/没有/);await assert.rejects(makeup('checkout',after,{reason:' '}),/有效/);
 await assert.rejects(makeup('checkout',after,{revision:0}),/刷新/);await assert.rejects(makeup('checkout',after,{},'other'),/仅本工单/);
 await makeup('checkout',after);await makeup('returned','2026-12-16T01:00:00Z');await makeup('checkout','2026-12-15T12:00:00Z');
 const v=f.state.visits[0],last=v.makeups.at(-1);assert.equal(v.checkout,undefined);assert.equal(v.returned,undefined);assert.equal(last.previousAt,after);assert.equal(last.originalAt,null);assert.equal(last.userId,'worker');assert.ok(Date.parse(last.registeredAt));assert.equal(last.source,'manual');
 f.row.currentNode='acceptance';await assert.rejects(makeup('checkout',after),/只可查看/);
});
test('missing arrival belongs to an existing departure, has no coordinates and supports the next visit',async()=>{
 const f=fixture({needConstruction:false,state:{appointmentAt:now,departedAt:now,pendingDeparture:{visitId:'trip',point:{at:now,...point,staffId:'11111111-1111-4111-8111-111111111111',userId:'worker'}}}});
 const fill=(p,t)=>record(f,'makeup','worker',{visitId:'trip',point:p,actualAt:t,reason:'忘记打卡'});
 await fill('arrival','2026-12-15T10:05:00Z');const v=f.state.visits[0];assert.equal(v.id,'trip');assert.equal(v.arrivalSource,'manual');assert.equal(v.longitude,null);assert.equal(v.latitude,null);assert.equal(f.state.pendingDeparture,undefined);
 await f.send(save('现场设备确认'));await fill('checkout','2026-12-15T11:00:00Z');await f.send({action:'sign',...point});assert.equal(f.state.visits.length,2);
});
test('hours are personal, versioned and hidden from normal execution and customers',async()=>{
 const f=fixture({needConstruction:false});f.fieldDoc.values.assistDebugStaffId=assistantId;
 const hours=(data={},user='assistant')=>record(f,'assistHours',user,{hours:1.5,note:'协助检查线路',...data});
 const args={revision:0,requestId:randomUUID()};await Promise.all([hours(args),hours(args)]);await hours(args);
 let d=await f.get('assistant');assert.equal(d.canEdit,false);assert.equal(d.assistHours.length,1);assert.equal(d.assistHours[0].staffId,assistantId);
 await assert.rejects(hours({...args,hours:3}),/已使用/);await assert.rejects(hours({revision:0}),/刷新/);
 for(const h of [0,-1,Infinity,NaN,'2',null])await assert.rejects(hours({hours:h}),/正数/);
 await assert.rejects(hours({staffId:'other'}),/正数/);await assert.rejects(hours({visitId:'another'}),/没有/);
 await assert.rejects(hours({},'worker'),/对应办理人/);await assert.rejects(hours({},'reviewer'),/仅本工单/);
 await assert.rejects(f.send(save('越权'),'assistant'),/仅本工单/);
 await hours({hours:2,note:'核对后更正'});assert.deepEqual((await f.get('assistant')).assistHours.map(r=>r.hours),[1.5,2]);
 assert.ok(!JSON.stringify(await f.get()).includes('核对后更正'));
 f.fieldDoc.values.assistDebugStaffId='other-worker';await assert.rejects(hours(),/仅本工单/);assert.deepEqual((await f.get('other')).assistHours,[]);
 await hours({hours:0.5,note:'第二位协助人'},'other');d=await f.get('manager',true);assert.deepEqual(d.assistHours.map(r=>r.staffId),[assistantId,assistantId,'other-worker']);
 assert.equal(f.state.draft.values.trainingStart,undefined);assert.equal(f.row.status,'pending_debugging');
 const locked=fixture({state:{...f.state,customerToken:'token',submittedVisitCount:1}});locked.fieldDoc.values.assistDebugStaffId=assistantId;
 await assert.rejects(record(locked,'assistHours','assistant',{hours:1,note:'锁定后'}),/只可查看/);
 const view=await locked.service.customer(locked.row.id,'token');
 assert.equal(view.ready,true);assert.equal(view.receivedAt,null);assert.equal(view.evaluation,null);assert.equal(view.includesAcceptance,false);
});
