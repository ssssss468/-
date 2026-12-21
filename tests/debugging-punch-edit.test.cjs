const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, now } = require('../scripts/check-debugging-inspection-service.cjs');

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
