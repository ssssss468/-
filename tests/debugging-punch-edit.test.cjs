const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, completed, now } = require('../scripts/check-debugging-inspection-service.cjs');

test('提交回单后可分别修改签退和回到驻点，不改签到、回单或工单节点', async () => {
  const state = { ...completed(), receiptAt: now };
  state.visits[0].id = 'current';
  const f = fixture({ state, needConstruction: false });
  f.row.currentNode = 'acceptance';
  f.row.status = 'pending_customer_acceptance';
  const location = { longitude: 113, latitude: 23, visitId: 'current' };
  await assert.rejects(f.send({action:'return', ...location}), /先完成本次签退/);
  await f.send({action:'checkout', ...location});
  await f.send({action:'return', ...location});
  const {checkout, returned} = (await f.get()).state.visits[0];
  const edit = {action:'correctPunch', point:'checkout', visitIndex:0, recordedAt:checkout.at,
    actualAt:'2026-12-15T10:10:00.000Z', longitude:113.2, latitude:23.2, address:'项目东门'};
  await assert.rejects(f.send({...edit, revision:0}), /刷新/);
  await assert.rejects(f.send({...edit, actualAt:'2026-12-15T09:00:00.000Z'}), /早于/);
  await f.send(edit);
  await assert.rejects(f.send(edit), /刷新/);
  const back = {...edit, point:'returned', recordedAt:returned.at, actualAt:'2026-12-15T10:40:00.000Z',
    address:'驻点', longitude:114, latitude:24};
  await assert.rejects(f.send({...back, actualAt:now}), /早于/);
  await f.send(back);
  await assert.rejects(f.send({action:'checkout', ...location}), /已完成签退/);
  const result = (await f.get()).state;
  const visit = result.visits[0];
  assert.equal(result.visits.length, 1);
  assert.equal(visit.at, now);
  assert.equal(visit.outAt, edit.actualAt);
  for (const change of [edit, back]) {
    const record = visit[change.point];
    assert.equal(record.at, change.actualAt);
    for (const key of ['address','longitude','latitude']) assert.equal(record[key], change[key]);
  }
  assert.equal(result.receiptAt, now);
  assert.equal(f.row.currentNode, 'acceptance');
  assert.equal(f.row.status, 'pending_customer_acceptance');
});

test('调试出发和到场打卡支持修改时间、地址和经纬度', async () => {
  const current = fixture({ debugMode: 'onsite', state: { appointmentAt: now } });
  await current.send({ action: 'depart', longitude: 113, latitude: 23 });
  let document = await current.get();
  const departure = document.state.pendingDeparture.point;
  await current.send({
    action: 'correctPunch',
    point: 'departure',
    visitIndex: 0,
    recordedAt: departure.at,
    actualAt: '2026-12-15T09:00:00.000Z',
    longitude: 113.2,
    latitude: 23.2,
    address: '修改后的出发地址',
  });
  document = await current.get();
  assert.equal(document.state.pendingDeparture.point.address, '修改后的出发地址');
  assert.equal(document.state.pendingDeparture.point.longitude, 113.2);

  await current.send({ action: 'sign', longitude: 113, latitude: 23 });
  document = await current.get();
  const arrival = document.state.visits[0];
  await current.send({
    action: 'correctPunch',
    point: 'arrival',
    visitIndex: 0,
    recordedAt: arrival.at,
    actualAt: '2026-12-15T09:30:00.000Z',
    longitude: 113.3,
    latitude: 23.3,
    address: '修改后的到场地址',
  });
  document = await current.get();
  assert.equal(document.state.visits[0].at, '2026-12-15T09:30:00.000Z');
  assert.equal(document.state.visits[0].address, '修改后的到场地址');
  assert.equal(document.state.visits[0].latitude, 23.3);
});
