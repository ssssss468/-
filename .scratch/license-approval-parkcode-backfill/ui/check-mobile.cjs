require('../../../scripts/register-server-ts.cjs');
const assert = require('node:assert/strict');
const {mobileWorkInfo} = require('../../../server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts');
const {deliveryFieldValuesSchema, contractDeliverySourceSchema} = require('../../../shared/delivery-source/delivery-fields.ts');
const row = {currentNode: 'debugging', status: 'pending_debugging', constructionExecution: null};
const doc = {
  values: deliveryFieldValuesSchema.parse({}),
  source: contractDeliverySourceSchema.parse({}),
  needConstruction: false, debugMode: 'onsite',
  subsystems: [
    {id: 'base:recMain', name: '主系统', parkcode: null, sourceParkcode: 'SOURCE', systemSoftware: 'ACMS'},
    {id: 'base:recOther', name: '另一系统', parkcode: 'OTHER', sourceParkcode: null, systemSoftware: '智泊云'},
  ],
};
const read = () => mobileWorkInfo(row, doc, new Map(), {canViewAcceptanceFiles: false});
const before = read();
assert.deepEqual(before.subsystems, ['主系统', '另一系统']);
assert.equal(before.subsystemDetails[0].parkcode, null);
doc.subsystems[0].parkcode = 'APPROVED';
const after = read();
assert.equal(after.subsystemDetails[0].parkcode, 'APPROVED');
assert.equal(after.subsystemDetails[1].parkcode, 'OTHER');
assert.equal(before.subsystemDetails[0].parkcode, null);
assert.equal(after.subsystemDetails[0].sourceParkcode, 'SOURCE');
console.log('PASS 6 checks: name-list compatibility, per-target current formal values, source separation and prior response retention');
