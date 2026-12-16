// Independent service-only regression. No application, browser, live DB or network.
// Reuse the existing fixture in memory without editing or executing its test body.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const fixturePath = path.join(root, 'scripts/check-debugging-inspection-service.cjs');
let source = fs.readFileSync(fixturePath, 'utf8').split('(async() => {')[0];
assert(source.includes('function fixture(') && source.includes('const completed ='));
source = source.replace("if (id === '@nestjs/common')", "if (id === './amap-checkin-address') return {resolveCheckinAddress:async()=> '隔离地址（非真实定位验收）'};\n    if (id === '@nestjs/common')");
source = source.replace('return {row,fieldDoc,service,get,send,snapshots,logs,', 'return {db,row,fieldDoc,service,get,send,snapshots,logs,');
const fixtureModule = new Module(fixturePath, module);
fixtureModule.paths = Module._nodeModulePaths(root);
fixtureModule._compile(source + '\nmodule.exports={fixture,completed,inspection,debugFile,now,debugging};', fixturePath);
const {fixture,completed,inspection,debugFile,now,debugging} = fixtureModule.exports;
let checks = 0;
const eq = (a,b) => {assert.deepEqual(a,b); checks++;};
const ok = value => {assert.ok(value); checks++;};
const fingerprint = f => JSON.stringify({state:f.state,revision:f.row.deliveryRevision,snapshots:f.snapshots,logs:f.logs});
async function denied(f, command, pattern, user) {
  const before = fingerprint(f);
  await assert.rejects(f.send(command,user),pattern); checks++;
  eq(fingerprint(f),before);
}
function onsite(state = completed()) {
  return fixture({needConstruction:false,debugMode:'onsite',state:{
    ...state,appointmentAt:now,departedAt:now,
    visits:[{departedAt:now,at:now,longitude:113,latitude:23,address:'隔离历史地址',staffId:'11111111-1111-4111-8111-111111111111',userId:'worker',outAt:null,outFile:null,signFile:debugFile}],
  }});
}
const snapshot = f => structuredClone(f.state.draft);
(async()=>{
  let f = onsite();
  const originalVisit = structuredClone(f.state.visits[0]);
  const originalDraft = snapshot(f), originalDone = [...f.state.done];
  await f.send({action:'save',draft:originalDraft});
  eq(f.row.deliveryRevision,1); eq(f.state.visits,[originalVisit]);
  eq(f.state.departedAt,now); eq(f.state.draft,originalDraft); eq(f.state.done,originalDone);
  eq(f.snapshots.at(-1).recordType,'procedure');
  // Cancelling the UI after this save requires no further service command.
  eq((await f.get()).state.visits[0].outAt,null);
  await denied(f,{action:'temporary',revision:0,draft:snapshot(f),file:debugFile},/刷新/);
  await denied(f,{action:'temporary',file:debugFile},/格式不正确/);
  await denied(f,{action:'temporary',draft:snapshot(f),file:{...debugFile,filePath:'debugging/other/file.jpg'}},/当前工单/);
  const tx = f.db.transaction;
  f.db.transaction = async()=>{throw new Error('isolated transaction unavailable');};
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/isolated transaction unavailable/);
  f.db.transaction = tx;
  const revision = f.row.deliveryRevision;
  await f.send({action:'temporary',revision,draft:snapshot(f),file:debugFile});
  eq(f.row.deliveryRevision,revision+1); ok(f.state.visits[0].outAt);
  eq(f.state.visits[0].outFile,debugFile); eq(f.state.departedAt,null);
  eq(f.state.draft,originalDraft); eq(f.state.done,originalDone); eq(f.state.visits.length,1);
  eq(f.snapshots.at(-1).recordType,'checkout');
  eq(f.row.currentNode,'debugging'); eq(f.row.status,'pending_debugging');
  eq(f.state.receiptAt,null); eq(f.state.returnPunch,null);
  eq((await f.get()).canEdit,true);
  await denied(f,{action:'temporary',revision,draft:snapshot(f),file:debugFile},/刷新/);
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/再次签到/);
  for(const command of [
    {action:'save',draft:snapshot(f)},
    {action:'task',task:'inspection',draft:snapshot(f)},
    {action:'receipt'},
  ]) await denied(f,command,/请先调试签到/);
  const ended = structuredClone(f.state.visits[0]);
  const revisitRevision = f.row.deliveryRevision;
  await denied(f,{action:'sign',revision:revisitRevision-1,longitude:113.1,latitude:23.1},/刷新/);
  // Current onsite rule: locate and sign again directly, without depart or photo.
  await f.send({action:'sign',revision:revisitRevision,longitude:113.1,latitude:23.1});
  eq(f.row.deliveryRevision,revisitRevision+1); eq(f.state.departedAt,null);
  eq(f.state.visits.length,2); eq(f.state.visits[0],ended);
  eq(f.state.visits[1].departedAt,null); eq(f.state.visits[1].signFile,null);
  eq(f.state.visits[1].longitude,113.1); eq(f.state.visits[1].latitude,23.1);
  eq(f.state.visits[1].address,'隔离地址（非真实定位验收）');
  eq(f.state.visits[1].outAt,null); eq(f.state.draft,originalDraft); eq(f.state.done,originalDone);
  eq(f.snapshots.at(-1).recordType,'checkin');
  const reopened = await f.get();
  eq(reopened.state.visits,f.state.visits); eq(reopened.state.draft,originalDraft); eq(reopened.state.done,originalDone);
  await denied(f,{action:'sign',revision:revisitRevision,longitude:113.1,latitude:23.1},/刷新/);
  await denied(f,{action:'sign',longitude:113.1,latitude:23.1},/重复签到/);
  await f.send({action:'save',draft:snapshot(f)});
  eq(f.state.done,originalDone);
  await f.send({action:'receipt'}); ok(f.state.receiptAt); eq(f.row.status,'pending_customer_acceptance');
  await denied(f,{action:'save',draft:snapshot(f)},/只可查看/);
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/只可查看/);
  await f.send({action:'return',longitude:113,latitude:23}); ok(f.state.returnPunch);
  await denied(f,{action:'return',longitude:113,latitude:23},/重复/);
  console.log('PASS: save -> explicit temporary -> blocked writes -> direct location-only revisit/sign -> receipt/return; draft/files/done/history preserved');

  f = onsite({draft:{values:{equipmentConsistent:'一致'},files:{}},done:[]});
  await f.send({action:'save',draft:snapshot(f)}); eq(f.state.visits[0].outAt,null);
  await f.send({action:'temporary',draft:snapshot(f),file:debugFile}); ok(f.state.visits[0].outAt);
  eq(f.state.draft.values,{equipmentConsistent:'一致'});
  f = onsite();
  const changed = snapshot(f); changed.values.equipmentConsistent='不一致'; changed.values.inconsistentNote='设备差异待核对';
  await f.send({action:'save',draft:changed}); eq(f.state.done,['devices','training']);
  await f.send({action:'temporary',draft:snapshot(f),file:debugFile}); eq(f.state.done,['devices','training']);
  await denied(f,{action:'save',draft:snapshot(f)},/仅本工单调试人员/,'other');
  f.fieldDoc.values.assistDebugStaffId='33333333-3333-4333-8333-333333333333';
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/仅本工单调试执行人员/,'assistant');
  f = fixture({needConstruction:false,debugMode:'remote'});
  await denied(f,{action:'save',draft:inspection()},/请先调试签到/);
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/请先调试签到/);
  await f.send({action:'appointment',appointmentAt:now});
  await f.send({action:'sign',longitude:113,latitude:23});
  await f.send({action:'save',draft:inspection()});
  await f.send({action:'temporary',draft:snapshot(f),file:debugFile});
  ok(f.state.visits[0].outAt);
  f = onsite(); f.row.currentNode='construction';
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/当前节点/);
  console.log('PASS: incomplete draft, selective done invalidation, assistant/other/node/remote boundaries');

  // Exercise actual persist() conflict branch. The old fixture otherwise always updates.
  f = onsite();
  let inserts=0;
  f.db.transaction = async callback => callback({
    update:()=>({set:()=>({where:()=>({returning:async()=>[]})})}),
    insert:()=>{inserts++; throw new Error('unexpected insert');},
  });
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/刷新后再办理/);
  eq(inserts,0);
  console.log('PASS: persistence CAS loser refuses snapshot/log writes (injected zero updated rows)');

  f = onsite();
  await denied(f,{action:'save',draft:{values:{unknownField:'x'},files:{}}},/字段与当前工单/);
  await denied(f,{action:'task',task:'training',draft:{values:{},files:{}}},/请补齐/);
  const saveTx = f.db.transaction;
  f.db.transaction = async()=>{throw new Error('isolated save unavailable');};
  await denied(f,{action:'save',draft:snapshot(f)},/isolated save unavailable/);
  f.db.transaction = saveTx;
  // Persist can succeed while its following get() fails. Retry must first read state.
  const get = f.service.get.bind(f.service);
  let gets = 0;
  f.service.get = async(...args)=>{
    if(++gets===2)throw new Error('isolated post-commit readback unavailable');
    return get(...args);
  };
  const beforeRevision = f.row.deliveryRevision;
  await assert.rejects(f.send({action:'temporary',draft:snapshot(f),file:debugFile}),/post-commit readback unavailable/); checks++;
  eq(f.row.deliveryRevision,beforeRevision+1); ok(f.state.visits[0].outAt);
  eq(f.snapshots.length,1);
  f.service.get = get;
  ok((await f.get()).state.visits[0].outAt);
  await denied(f,{action:'temporary',revision:beforeRevision,draft:snapshot(f),file:debugFile},/刷新/);
  await denied(f,{action:'temporary',draft:snapshot(f),file:debugFile},/再次签到/);
  console.log('PASS: validation/save failure unchanged; committed checkout survives response-read failure and retry creates no duplicate');

  // Characterize the contract hazard; passing is confirmation of the risk, not desired UI behavior.
  f = onsite();
  await f.send({action:'save',draft:snapshot(f)});
  await f.send({action:'temporary',draft:{values:{},files:{}},file:debugFile});
  eq(f.state.draft,{values:{},files:{}}); eq(f.state.done,[]);
  eq(debugging.debuggingCommand.safeParse({action:'temporary',revision:0,file:debugFile}).success,false);
  console.log('CONFIRMED CONTRACT RISK: temporary requires full draft and accepts empty draft as replacement');
  console.log(`PASS: ${checks} independent service assertions; real service + schemas, isolated persistence/address boundary; no live acceptance`);
})().catch(error=>{console.error(error);process.exitCode=1;});
