require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { plainToInstance } = require('class-transformer');
const { SaveContractDto } = require('../dist/server/modules/delivery/legacy/modules/archive/archive.dto');
const { CreateDeliveryTicketDto } = require('../dist/server/modules/delivery/legacy/modules/ticket/ticket.dto');
const { DeliveryDirectoryService } = require('../dist/server/modules/delivery/directory.service');
const { getTableName } = require('drizzle-orm');
const { canonicalDebugModeSchema, DEBUG_MODES } = require('../dist/shared/delivery-source/debug-mode');
const { REVIEW_SCENES, findReviewScene, reviewTaskScene } = require('../dist/shared/delivery-source/review-scenes');

test('legacy clients are canonicalized before DTO validation and only two current modes are exposed', () => {
  assert.deepEqual(DEBUG_MODES, ['onsite', 'none']);
  assert.equal(plainToInstance(SaveContractDto, { debugMode: 'remote' }).debugMode, 'onsite');
  assert.equal(plainToInstance(CreateDeliveryTicketDto, { debugMode: 'remote' }).debugMode, 'onsite');
  assert.equal(canonicalDebugModeSchema.parse('remote'), 'onsite');
  assert.equal(canonicalDebugModeSchema.safeParse('unknown').success, false);
});

test('real Base directory synchronization maps current and historical descriptions, keeping unknown contracts out of effective choices', async () => {
  const descriptions = ['需调试', '线上调试', '线下调试', '无需调试', '未知', ''];
  const contracts = descriptions.map((description, index) => ({
    record_id: 'recContract' + index,
    fields: { 合同号: 'SOURCE-' + index, 施工要求: '无需施工', 调试要求: description },
  }));
  const writes = [];
  const base = { search: async key => ({ items: key === 'contracts' ? contracts : [], has_more: false }) };
  const db = { insert: table => ({ values: values => ({
    onConflictDoUpdate: async () => writes.push({ table: getTableName(table), values }),
  }) }) };
  await new DeliveryDirectoryService(base, db).ensure();
  const rows = writes.find(write => write.table === 'dly_contract').values;
  assert.deepEqual(rows.slice(0, 4).map(row => row.debugMode), ['onsite', 'onsite', 'onsite', 'none']);
  assert.deepEqual(rows.slice(0, 4).map(row => row.status), Array(4).fill('effective'));
  for (const row of rows.slice(4)) {
    assert.equal(row.status, 'draft');
    assert.notEqual(row.debugMode, 'none');
  }
});

test('review choices expose the same two requirements while historical remote scene links resolve to required debugging', () => {
  assert.ok(REVIEW_SCENES.every(scene => ['onsite', 'none'].includes(scene.debugMode)));
  assert.ok(REVIEW_SCENES.every(scene => !/线上调试|线下调试/.test(scene.label)));
  assert.equal(findReviewScene('remote-online-basic').debugMode, 'onsite');
  assert.equal(findReviewScene('stage-debugging-remote-basic').label, '调试阶段 / 需调试 / basic');
  assert.equal(reviewTaskScene('remote-online-basic', 'debugging'), 'stage-debugging-onsite-basic');
});
