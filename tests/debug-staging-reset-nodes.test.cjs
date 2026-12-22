const test = require('node:test');
const assert = require('node:assert/strict');

const { debuggingNodeComplete, debuggingReceiptBlockers } = require('../dist/shared/delivery-source/task-submit-validation');

const baseVisit = {
  id: 'visit-1',
  at: '2026-12-22T08:00:00.000Z',
  longitude: 113,
  latitude: 23,
  address: '现场',
  staffId: 'staff',
  userId: 'user',
  outAt: '2026-12-22T08:30:00.000Z',
  outFile: null,
  signFile: null,
  checkout: { at: '2026-12-22T08:20:00.000Z' },
  returned: { at: '2026-12-22T08:30:00.000Z' },
};

function document(visits, pendingDeparture = null) {
  return {
    state: {
      appointmentAt: '2026-12-22T07:00:00.000Z',
      visits,
      pendingDeparture,
      draft: { values: {}, files: {} },
    },
    templateChanges: [],
    fields: {
      values: { subsystemIds: [] },
      subsystems: [],
      source: { acceptanceRequirement: '' },
    },
    inspectionContext: null,
  };
}

test('暂存结束本次到访后签到与签退节点都回到未完成', () => {
  const staged = document([{ ...baseVisit, closedBySave: true }]);
  assert.equal(debuggingNodeComplete(staged, staged.state.draft, 'checkin'), false);
  assert.equal(debuggingNodeComplete(staged, staged.state.draft, 'return'), false);
  const blockers = debuggingReceiptBlockers(staged, staged.state.draft);
  const checkin = blockers.find(item => item.key === 'checkin');
  const ret = blockers.find(item => item.key === 'return');
  assert(checkin && checkin.errors.includes('现场签到'));
  assert(ret && ret.errors.includes('签退打卡') && ret.errors.includes('回到驻点打卡'));
});

test('再次到场签到后签到恢复已完成，完成新签退后签退恢复已完成', () => {
  const nextVisit = { ...baseVisit, id: 'visit-2', outAt: null, checkout: undefined, returned: undefined };
  const signed = document([{ ...baseVisit, closedBySave: true }, nextVisit]);
  assert.equal(debuggingNodeComplete(signed, signed.state.draft, 'checkin'), true);
  assert.equal(debuggingNodeComplete(signed, signed.state.draft, 'return'), false);
  const checkedOut = document([{ ...baseVisit, closedBySave: true }, { ...nextVisit, outAt: baseVisit.outAt, checkout: baseVisit.checkout, returned: baseVisit.returned }]);
  assert.equal(debuggingNodeComplete(checkedOut, checkedOut.state.draft, 'checkin'), true);
  assert.equal(debuggingNodeComplete(checkedOut, checkedOut.state.draft, 'return'), true);
});
