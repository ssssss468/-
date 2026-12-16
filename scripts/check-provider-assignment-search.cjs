// node scripts/check-provider-assignment-search.cjs
const assert = require('node:assert/strict');
const { ProviderAssignmentService } = require('../dist/server/modules/delivery/provider-assignment.service');

const providers = [
  { id: '11111111-1111-4111-8111-111111111111', name: '北京AKE运维' },
  { id: '22222222-2222-4222-8222-222222222222', name: 'akeparking服务商' },
  { id: '33333333-3333-4333-8333-333333333333', name: '上海服务' },
];
const people = [
  { id: '44444444-4444-4444-8444-444444444444', name: '张三', providerId: '11111111-1111-4111-8111-111111111111' },
  { id: '55555555-5555-4555-8555-555555555555', name: '李四', providerId: '22222222-2222-4222-8222-222222222222' },
  { id: '66666666-6666-4666-8666-666666666666', name: '张小明', providerId: '11111111-1111-4111-8111-111111111111' },
  { id: '77777777-7777-4777-8777-777777777777', name: '停用人员', providerId: '11111111-1111-4111-8111-111111111111' },
];
const service = Object.create(ProviderAssignmentService.prototype);
service.get = async () => ({});
service.approvedProviderArchive = async () => providers.map(({ id, name }) => ({ id, name, key: id }));
service.eligibleExternalStaff = async providerId => {
  if (!providerId) throw new Error('person search must be provider-scoped');
  return people.filter(person => person.providerId === providerId && person.name !== '停用人员');
};

async function check() {
  const allProviders = await service.providerOptionsPage('ticket', 'user', [], '', 1);
  assert.deepEqual(allProviders.items.map(item => item.name), ['北京AKE运维', '上海服务', 'akeparking服务商']);
  assert.equal(allProviders.hasMore, false);
  const keywordProviders = await service.providerOptionsPage('ticket', 'user', [], '  ake ', 1);
  assert.deepEqual(keywordProviders.items.map(item => item.name), ['北京AKE运维', 'akeparking服务商']);
  const pagedProviders = await service.providerOptionsPage('ticket', 'user', [], '', 1);
  assert.equal(pagedProviders.items.length, 3);
  await assert.rejects(service.providerOptionsPage('ticket', 'user', [], 'a'.repeat(101)), /搜索参数不正确/);
  await assert.rejects(service.providerOptionsPage('ticket', 'user', [], '', 0), /搜索参数不正确/);

  assert.deepEqual(await service.providerStaffOptionsPage('ticket', '', 'user', [], '', 1), { items: [], hasMore: false });
  const providerPeople = await service.providerStaffOptionsPage('ticket', '11111111-1111-4111-8111-111111111111', 'user', [], '', 1);
  assert.deepEqual(providerPeople.items.map(item => item.name).sort(), ['张三', '张小明']);
  const fuzzyPeople = await service.providerStaffOptionsPage('ticket', '11111111-1111-4111-8111-111111111111', 'user', [], ' 小 ', 1);
  assert.deepEqual(fuzzyPeople.items.map(item => item.name), ['张小明']);
  const otherProviderPeople = await service.providerStaffOptionsPage('ticket', '22222222-2222-4222-8222-222222222222', 'user', [], '张', 1);
  assert.deepEqual(otherProviderPeople.items, []);
  const many = Array.from({ length: 31 }, (_, index) => ({ id: 'm-' + index, name: '人员' + index, providerId: '11111111-1111-4111-8111-111111111111' }));
  service.eligibleExternalStaff = async () => many;
  const page = await service.providerStaffOptionsPage('ticket', '11111111-1111-4111-8111-111111111111', 'user', [], '', 1);
  assert.equal(page.items.length, 30);
  assert.equal(page.hasMore, true);

  service.job = async () => ({ state: 'pending' });
  service.member = async () => true;
  service.refreshCard = async () => {};
  service.debugNotifications = { deliver: async () => {} };
  service.db = { transaction: async () => ({ success: true }) };
  service.eligibleExternalStaff = async providerId => {
    if (!providerId) throw new Error('person search must be provider-scoped');
    return people.filter(person => person.providerId === providerId && person.name !== '停用人员');
  };
  const baseInput = {
    revision: 1,
    constructionProviderId: '11111111-1111-4111-8111-111111111111',
    constructionStaffId: '44444444-4444-4444-8444-444444444444',
    debugProviderId: '',
    debugStaffId: '',
    constructionChecklistUrl: 'https://akeparking.feishu.cn/docs/checklist',
    constructionProjectList: '施工资料',
    constructionProjectListUrl: 'https://akeparking.feishu.cn/file/construction.pdf',
    debugProjectList: '',
    debugProjectListUrl: undefined,
  };
  await assert.rejects(
    service.complete('ticket', { ...baseInput, constructionProviderId: '' }, 'user'),
    /请选择施工服务商/,
  );
  await assert.rejects(
    service.complete('ticket', { ...baseInput, constructionStaffId: '55555555-5555-4555-8555-555555555555' }, 'user'),
    /所选人员不属于已准入服务商的启用联系人/,
  );
  await assert.rejects(
    service.complete('ticket', { ...baseInput, debugProviderId: '', debugStaffId: '44444444-4444-4444-8444-444444444444' }, 'user'),
    /请先选择调试服务商/,
  );
  await assert.rejects(
    service.complete('ticket', { ...baseInput, debugProviderId: '22222222-2222-4222-8222-222222222222', debugStaffId: '44444444-4444-4444-8444-444444444444' }, 'user'),
    /所选人员不属于已准入服务商的启用联系人/,
  );
  await assert.doesNotReject(service.complete('ticket', baseInput, 'user'));
  console.log('PASS provider and personnel fuzzy search, paging, provider scoping');
}
check().catch(error => { console.error(error); process.exitCode = 1; });






