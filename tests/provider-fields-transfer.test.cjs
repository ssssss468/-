require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function(name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = require('path').resolve(__dirname, '../dist/shared', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DeliveryFieldsService } = require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service.js');
const { manualDeliveryCreateSchema, readDeliveryFieldValues } = require('../dist/shared/delivery-source/delivery-fields.js');

const ticketId = '11111111-1111-4111-8111-111111111111';
const currentWorker = '22222222-2222-4222-8222-222222222222';
const nextWorker = '33333333-3333-4333-8333-333333333333';
const assist = '44444444-4444-4444-8444-444444444444';

function database(row) {
  const data = {
    dly_ticket: [row],
    dly_contract: [],
    dly_service_project: [],
    dly_ticket_log: [],
    dly_sys_param: [],
    dly_staff: [
      { id: currentWorker, name: '原施工服务商', status: 'active' },
      { id: nextWorker, name: '新施工服务商', status: 'active' },
      { id: assist, name: '协助调试服务商', status: 'active' },
    ],
  };
  const dialect = new PgDialect();
  const matches = (candidate, predicate) => {
    if (!predicate) return true;
    const query = dialect.sqlToQuery(predicate);
    for (const match of query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)) {
      const property = match[1].replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
      if (candidate[property] !== query.params[Number(match[2]) - 1]) return false;
    }
    return true;
  };
  const db = {
    data,
    select: () => ({
      from: table => ({
        where: predicate => ({
          limit: () => ({
            then: (ok, no) => Promise.resolve(data[getTableName(table)]
              .filter(candidate => matches(candidate, predicate))
              .slice(0, 1)).then(ok, no),
          }),
        }),
      }),
    }),
    update: table => ({
      set: patch => ({
        where: predicate => ({
          returning: async () => {
            const rows = data[getTableName(table)].filter(candidate => matches(candidate, predicate));
            for (const candidate of rows) Object.assign(candidate, structuredClone(patch));
            return rows.map(candidate => ({ id: candidate.id }));
          },
        }),
      }),
    }),
    insert: table => ({
      values: values => ({
        onConflictDoNothing: async () => {
          data[getTableName(table)].push(structuredClone(values));
          return [];
        },
        then: async (ok, no) => {
          data[getTableName(table)].push(structuredClone(values));
          return Promise.resolve([]).then(ok, no);
        },
      }),
    }),
    transaction: async callback => {
      const backup = structuredClone(data);
      try {
        return await callback(db);
      } catch (error) {
        for (const key of Object.keys(data)) data[key] = structuredClone(backup[key]);
        throw error;
      }
    },
  };
  return db;
}

function fixture() {
  const row = {
    id: ticketId,
    ticketNo: 'SC-TEST-001',
    ticketType: 'delivery',
    needConstruction: true,
    dispatchMode: 'onsite',
    currentNode: 'construction',
    status: 'in_progress',
    projectId: null,
    contractId: null,
    deliveryRevision: 12,
    deliveryFields: readDeliveryFieldValues({
      constructionStaffId: currentWorker,
      debugStaffId: assist,
      assistDebugStaffId: assist,
    }),
    createdBy: 'creator',
    updatedBy: 'creator',
    updatedAt: new Date(),
  };
  const db = database(row);
  const logs = [];
  const support = {
    getTicketOrThrow: async () => db.data.dly_ticket[0],
    writeLog: async (...entry) => logs.push(entry),
  };
  const notifications = {
    queued: [],
    delivered: [],
    enqueueConstructionTransfer: async (tx, id, staffId, operator, revision) => notifications.queued.push([id, staffId, operator, revision]),
    deliver: async id => notifications.delivered.push(id),
  };
  const providerContacts = {
    resolveExternalStaff: async staffId => {
      const record = db.data.dly_staff.find(item => item.id === staffId);
      if (!record) throw new Error('所选人员不属于已准入服务商的启用联系人，请重新选择');
      return {
        id: record.id, name: record.name, providerId: 'providers',
        sourceStaffId: record.id, sourceRecordId: 'rec-' + record.id,
        providerKey: 'provider-key', providerName: '服务商',
      };
    },
    materializeExternalStaff: async person => db.data.dly_staff.find(item => item.id === person.id),
  };
  const service = new DeliveryFieldsService(
    db, support, undefined, notifications, undefined, undefined, undefined, undefined, undefined, undefined, providerContacts,
  );
  service.get = async () => ({
    values: readDeliveryFieldValues(db.data.dly_ticket[0].deliveryFields),
    providerStaffNames: {
      constructionStaffName: '新施工服务商',
      debugStaffName: '调试服务商',
      assistDebugStaffName: '协助调试服务商',
    },
    constructionTransferState: { canTransfer: true, reason: '' },
  });
  return { db, row, logs, notifications, service };
}

test('创建请求禁止提前指定三类服务商', async () => {
  const base = {
    contractId: ticketId,
    needConstruction: true,
    debugMode: 'onsite',
    source: {
      salesUserId: 'sales',
      salesName: '销售员',
      serviceLevel: '',
      surveyTicketNo: '',
      acceptanceRequirement: 'online',
    },
    values: readDeliveryFieldValues({
      province: '广东省',
      city: '深圳市',
      district: '南山区',
      serviceAddress: '完整地址',
      longitude: 113,
      latitude: 22,
      parkingContact: '联系人',
      parkingContactPhone: '13800000000',
      operatorInfo: '隔离测试管理方',
      plannedConstructionStart: '2026-12-17T09:00:00+08:00',
      plannedConstructionEnd: '2026-12-17T18:00:00+08:00',
    }),
  };
  for (const [key, value] of [
    ['constructionStaffId', currentWorker],
    ['debugStaffId', assist],
    ['assistDebugStaffId', assist],
  ]) {
    const result = manualDeliveryCreateSchema.safeParse({
      ...base,
      values: { ...base.values, [key]: value },
    });
    assert.equal(result.success, false);
    assert.match(result.error?.issues[0]?.message ?? '', /创建时指定/);
  }
  assert.equal(manualDeliveryCreateSchema.safeParse(base).success, true);
});

test('施工服务商专用转派保留状态和其他角色并排队施工卡', async () => {
  const f = fixture();
  await f.service.transferConstruction(ticketId, nextWorker, 12, 'operator');
  const updated = f.db.data.dly_ticket[0];
  assert.equal(updated.deliveryFields.constructionStaffId, nextWorker);
  assert.equal(updated.deliveryFields.debugStaffId, assist);
  assert.equal(updated.deliveryFields.assistDebugStaffId, assist);
  assert.equal(updated.handlerStaffId, nextWorker);
  assert.equal(updated.status, 'in_progress');
  assert.equal(updated.deliveryRevision, 13);
  assert.equal(f.notifications.queued.length, 1);
  assert.deepEqual(f.notifications.queued[0], [ticketId, nextWorker, 'operator', 13]);
  assert.deepEqual(f.notifications.delivered, [ticketId]);
  assert.equal(f.db.data.dly_ticket_log.length, 1);
  assert.match(f.db.data.dly_ticket_log[0].content, /施工服务商由/);

  await f.service.transferConstruction(ticketId, currentWorker, 13, 'operator');
  await assert.rejects(f.service.transferConstruction(ticketId, nextWorker, 12, 'operator'), /工单已被其他人修改/);
});

test('施工转派按 Base 服务商联系人校验，PG 无档案时物化后回填', async () => {
  const f = fixture();
  const baseOnlyId = '55555555-5555-4555-8555-555555555555';
  f.service.providerContacts = {
    resolveExternalStaff: async staffId => ({
      id: staffId, name: '江泽二', providerId: 'providers',
      sourceStaffId: staffId, sourceRecordId: 'rec-contact',
      providerKey: 'provider-key', providerName: '佛山市粤智建科技有限公司',
    }),
    materializeExternalStaff: async person => {
      const record = { id: person.id, name: person.name, status: 'active', staffType: 'provider_engineer' };
      f.db.data.dly_staff.push(record);
      return record;
    },
  };
  await f.service.transferConstruction(ticketId, baseOnlyId, 12, 'operator');
  const updated = f.db.data.dly_ticket[0];
  assert.equal(updated.deliveryFields.constructionStaffId, baseOnlyId);
  assert.equal(updated.handlerStaffId, baseOnlyId);
  assert.deepEqual(f.notifications.queued[0], [ticketId, baseOnlyId, 'operator', 13]);
  assert.equal(f.db.data.dly_staff.some(item => item.id === baseOnlyId), true);
});
