const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildFixture, id, load } = require('./fixture-data.cjs');
(async () => {
  const { document, detail, work, association } = await buildFixture();
  assert.equal(detail.document.ticketId, id);
  assert.deepEqual(detail.document.materialRows, document.materialRows);
  assert.deepEqual(detail.document.subsystems, document.subsystems);
  assert.equal(detail.document.source.erpSource, undefined);
  assert.equal(detail.document.values.manualSource, undefined);
  assert.deepEqual(detail.document.values.acceptanceFiles, []);
  assert.equal(detail.document.values.constructionDraft, undefined);
  assert.equal(document.values.acceptanceFiles.length, 1);
  assert.equal(document.values.constructionDraft.note, '不属于共同详情的执行草稿');
  assert.equal(detail.createdAt, '2026-12-16T01:00:00.000Z');
  assert.equal(detail.serviceLevel, 'SLA-B');
  assert.equal(detail.constructionText, '需施工');
  assert.equal(detail.debugText, '需调试');
  assert.equal(detail.statusLabel, '待审核');
  assert.equal(detail.projectManager, '地址匹配负责人');
  assert.equal(detail.salesName, '可读销售姓名');
  assert.equal(document.providerStaffNames.assistDebugStaffName, '协助丙');
  assert.equal(work.info.contractNo, document.contractNo);
  assert.equal(document.contractName, '共同合同');
  assert.equal(detail.document.contractName, document.contractName);
  assert.equal(work.info.contractName, document.contractName);
  assert.equal(work.info.salesName, document.salesDisplayName);
  assert.deepEqual(work.info.materialRows, document.materialRows);
  assert.equal(work.info.subsystemDetails[0].parkcode, 'PARK-001');
  assert.equal(work.info.subsystemDetails[0].number, 'SYS-202612-000123');
  assert.equal(work.info.subsystemDetails[0].softwareSystem, '停车系统');
  assert.equal(work.info.subsystemDetails[0].systemSoftware, '正式软件');
  assert.equal(work.info.longitude, 113);
  assert.equal(work.info.latitude, 23);
  const { mobileWorkInfo: infoProjection } = load('server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts');
  const canonicalProviders = infoProjection({ currentNode: 'construction', handlerStaffId: id }, {
    ...document, providerStaffNames: { constructionStaffName: null, debugStaffName: '正式调试服务商', assistDebugStaffName: null },
  }, new Map([[id, '旧处理人']]), { canViewAcceptanceFiles: false });
  assert.equal(canonicalProviders.constructionStaffName, null);
  assert.equal(canonicalProviders.debugStaffName, '正式调试服务商');
  await assert.rejects(association.ticketView(id, 'other-person', []), /仅本任务办理人/);
  const { mobileWorkInfo } = load('server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts');
  const legacy = mobileWorkInfo({ currentNode: null }, {
    ...document, contractNo: null, contractName: null, salesDisplayName: null, source: { ...document.source, salesName: '', salesUserId: '' },
    values: { ...document.values, longitude: null, latitude: null, constructionStaffId: '', debugStaffId: '', assistDebugStaffId: '' },
    materialRows: [], subsystems: [], needConstruction: null,
  }, new Map(), { canViewAcceptanceFiles: false });
  assert.equal(legacy.salesName, null);
  assert.equal(legacy.contractName, null);
  assert.deepEqual(legacy.materialRows, []);
  assert.equal(legacy.constructionRequirement, null);
  const noRequirements = mobileWorkInfo({ currentNode: null }, {
    ...document, needConstruction: false, debugMode: 'none',
  }, new Map(), { canViewAcceptanceFiles: false });
  assert.equal(noRequirements.constructionRequirement, '无需施工');
  assert.equal(noRequirements.debugRequirement, '无需调试');
  const { DeliveryFieldsService } = load('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts');
  const chain = { from() { return chain; }, where() { return chain; }, limit: async () => [], then(resolve) { return Promise.resolve([]).then(resolve); } };
  const directory = { listUsersByIds: async ids => {
    assert.deepEqual(ids, ['unmapped-platform-id']);
    return [{ name: { zh_cn: '平台目录销售员' } }];
  } };
  const fields = new DeliveryFieldsService({ select: () => chain }, {}, undefined, undefined, {
    selected: async () => [], projectReference: () => '',
  }, directory);
  const { row } = require('./fixture-data.cjs');
  fields.context = async () => ({
    row: { ...row, deliveryFields: { ...document.values, manualSource: { ...document.source, salesName: '', salesUserId: 'unmapped-platform-id' } } },
    sourceContract: null, project: null, projectId: null,
  });
  fields.resolveManager = async () => ({ staffId: null });
  assert.equal((await fields.get(id)).salesDisplayName, '平台目录销售员');
  directory.listUsersByIds = async () => { throw new Error('目录暂不可用'); };
  assert.equal((await fields.get(id)).salesDisplayName, null);
  fs.writeFileSync(path.join(__dirname, 'fixture.json'), JSON.stringify({ document, detail, work, legacy }, null, 2));
  console.log(JSON.stringify({ pass: true, cases: 31, sameId: document.ticketId, productionWrites: 0 }));
})().catch(error => { console.error(error); process.exitCode = 1; });
