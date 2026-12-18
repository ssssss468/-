const { load } = require('./load-server.cjs');
const { PgDialect } = require('drizzle-orm/pg-core');
const { readDeliveryFieldValues, readContractDeliverySource } = load('shared/delivery-source/delivery-fields.ts');
const { DeliveryFieldsService } = load('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts');
const { ProjectAssociationService } = load('server/modules/delivery/project-association.service.ts');
const { mobileWorkInfo } = load('server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts');
const { ticket, contract, staff } = load('server/modules/delivery/legacy/database/schema.ts');
const id = '11111111-1111-4111-8111-111111111111';
const people = [
  { id, platformUserId: '1001', name: '可读销售姓名' },
  { id: '22222222-2222-4222-8222-222222222222', name: '地址匹配负责人' },
  { id: '33333333-3333-4333-8333-333333333333', name: '施工甲' },
  { id: '44444444-4444-4444-8444-444444444444', name: '调试乙' },
  { id: '55555555-5555-4555-8555-555555555555', name: '协助丙' },
];
const source = readContractDeliverySource({
  salesUserId: '1001', serviceLevel: 'SLA-B', acceptanceRequirement: 'offline_customer',
  materialOrderNo: 'ORDER-001',
  materialRows: [{ serviceMaterialCode: 'MAT-001', materialList: '物料一\n第二行' }, { serviceMaterialCode: 'MAT-002', materialList: '物料二' }],
});
const row = {
  id, ticketNo: 'SC-QA-PARITY', title: '共同字段核验',
  ticketType: 'delivery', createdAt: new Date('2026-12-16T01:00:00Z'),
  status: 'pending_internal_acceptance', currentNode: 'construction',
  contractId: id, projectId: id, needConstruction: null, dispatchMode: null,
  handlerStaffId: people[3].id, contactName: '旧联系人', contactPhone: '旧电话',
  serviceAddress: '旧地址', deliveryRevision: 3,
  deliveryFields: readDeliveryFieldValues({
    serviceAddress: '广东省佛山市禅城区隔离地址', province: '广东省', city: '佛山市', district: '禅城区',
    longitude: 113, latitude: 23, projectManagerStaffId: id, operatorInfo: '运营管理单位',
    parkingContact: '现场联系人甲', parkingContactPhone: '总机转001（工作日）',
    plannedConstructionStart: '2026-12-16T01:30:00Z', plannedConstructionEnd: '2026-12-17T02:30:00Z',
    constructionStaffId: people[2].id, debugStaffId: people[3].id, assistDebugStaffId: people[4].id,
    constructionChecklistUrl: 'https://example.com/checklist.pdf?x=1&y=2',
    constructionProjectList: '施工资料', constructionProjectListUrl: 'https://example.com/construction.pdf',
    debugProjectList: '历史调试资料',
    orderNo: 'ORDER-001', subsystemIds: ['base:recQA'],
    manualSource: source,
    constructionDraft: { note: '不属于共同详情的执行草稿' },
    acceptanceFiles: [{ name: '验收附件.pdf', url: 'https://example.com/restricted.pdf', filePath: 'isolated/restricted.pdf' }],
  }),
};
const sourceContract = { id, docNo: 'AKE-QA-001', title: '共同合同', deliverySource: source, needConstruction: true, debugMode: 'remote', projectId: id, orderNo: 'ORDER-001' };
const project = { id, name: '正式关联项目', address: '项目地址' };
const subsystem = {
  id: 'base:recQA', name: '历史子系统名称', number: 'SYS-202612-000123',
  softwareSystem: '停车系统', systemSoftware: '正式软件',
  parkcode: 'PARK-001', sourceParkcode: 'SOURCE-UNVERIFIED',
};
const dialect = new PgDialect();
const db = {
  select() {
    let table, condition;
    const chain = {
      from(value) { table = value; return chain; },
      where(value) { condition = value; return chain; },
      limit() { return chain; },
      then(resolve, reject) {
        let rows = table === ticket ? [row] : table === contract ? [sourceContract] : [];
        if (table === staff) {
          const query = dialect.sqlToQuery(condition);
          rows = people.filter(person => query.params.includes(person.id) || query.params.includes(person.platformUserId));
        }
        return Promise.resolve(rows).then(resolve, reject);
      },
    };
    return chain;
  },
};
async function buildFixture() {
  const fields = new DeliveryFieldsService(db, {}, undefined, undefined, {
    selected: async () => [subsystem], projectReference: () => 'recProject',
  });
  fields.context = async () => ({ row, sourceContract, project, projectId: id });
  fields.resolveManager = async () => ({ staffId: people[1].id });
  const document = await fields.get(id);
  const association = new ProjectAssociationService(db, {}, {}, {}, {}, {}, {}, fields);
  association.job = async () => ({ state: 'complete' });
  association.member = async (_job, user) => user === 'authorized';
  const detail = await association.ticketView(id, 'authorized', []);
  const info = mobileWorkInfo(row, document, new Map(people.map(person => [person.id, person.name])), { canViewAcceptanceFiles: false });
  const work = { ticketNo: row.ticketNo, createdAt: row.createdAt.toISOString(), projectName: document.projectName, serviceAddress: document.values.serviceAddress,
    context: { title: row.title, status: row.status, currentNode: row.currentNode }, info };
  return { document, detail, work, association };
}
module.exports = { buildFixture, load, row, id };
