require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase, createBase } = require('./subsystem-create-store.cjs');
const { SubsystemCreateService } = require('../dist/server/modules/service-center/subsystem-create.service.js');
const { SubsystemManageService } = require('../dist/server/modules/service-center/subsystem-manage.service.js');
const { SubsystemNumberService, subsystemNumber } = require('../dist/server/modules/service-center/subsystem-number.service.js');
const { createSubsystemSchema, updateSubsystemSchema } = require('../dist/shared/subsystem-management.js');
const payload = (requestId = '00000000-0000-4000-8000-000000000001') => ({
  requestId, projectId: 'recProject', softwareSystem: '停车收费系统', parkingSpaceCount: 100, channelCount: 2,
  softwareType: 'ACMS', solution: '', note: '隔离资料',
});
const setup = () => {
  const database = createDatabase(), base = createBase();
  const numbers = new SubsystemNumberService(database);
  return {
    database, base, numbers,
    service: new SubsystemCreateService(base, numbers, database),
    manage: new SubsystemManageService(base, database),
  };
};
test('实际创建服务保存正式档案、子系统名称、服务地址经纬度和独立编号', async () => {
  const { service, base } = setup();
  const result = await service.create(payload(), 'actor', '操作人');
  assert.match(result.number, /^SYS-\d{6}-000001$/);
  assert.equal(result.record.values['子系统编号'], result.number);
  assert.equal(result.record.values['子系统名称'], '停车收费系统+ACMS');
  assert.equal(result.record.values['服务地址'], '隔离项目地址');
  assert.equal(result.record.values['经度'], 113.264);
  assert.equal(result.record.values['纬度'], 23.132);
  assert.equal(result.record.values['创建人'], '操作人');
  assert.equal(result.record.values['软件系统'], '停车收费系统');
  assert.equal(result.record.values['车位数'], 100);
  assert.deepEqual(result.record.values['所属项目'], ['recProject']);
  assert.deepEqual(result.record.labels['所属项目'], ['隔离项目']);
  const write = base.calls.find(call => call.operation === 'create').fields;
  assert.equal(write['实例核实状态'], '待核实');
  assert.equal(write['子系统名称'], '停车收费系统+ACMS');
  assert.equal(write['服务地址'], '隔离项目地址');
  assert.equal(write['经度'], 113.264);
  assert.equal(write['纬度'], 23.132);
  assert.equal(typeof write['创建时间'], 'number');
  assert.equal(write['创建人'], '操作人');
  assert.equal(write['车位数'], 100);
  assert.equal(write['通道数'], 2);
  assert(!Object.hasOwn(write, '业务系统名称'), '业务系统名称由授权审批回填，不在创建时写入');
  for (const field of ['业务系统parkcode', '授权有效期']) assert(!Object.hasOwn(write, field));
  assert.deepEqual(write['解决方案标签'], []);
});
test('创建时允许手动编辑服务地址和经纬度，经纬度需成对填写', async () => {
  const { service, base } = setup();
  const result = await service.create({ ...payload(), address: '手填地址', longitude: 114.5, latitude: 22.5 }, 'actor');
  assert.equal(result.record.values['服务地址'], '手填地址');
  assert.equal(result.record.values['经度'], 114.5);
  await assert.rejects(service.create({ ...payload('00000000-0000-4000-8000-000000000009'), longitude: 114.5, latitude: null }, 'actor'));
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 1);
});
test('同项目同软件系统与类型只能建一个，同次请求在新服务实例重试仍回同记录和编号', async () => {
  const { service, base, numbers, database } = setup();
  const one = await service.create(payload(), 'actor');
  const again = await new SubsystemCreateService(base, numbers, database).create(payload(), 'actor');
  assert.equal(one.record.id, again.record.id);
  assert.equal(one.number, again.number);
  assert.equal(again.reused, true);
  await assert.rejects(service.create(payload('00000000-0000-4000-8000-000000000002'), 'actor'), /同一项目下已存在/);
  const two = await service.create({ ...payload('00000000-0000-4000-8000-000000000003'), softwareType: '智汇云' }, 'actor');
  assert.notEqual(one.number, two.number);
  assert.notEqual(one.record.id, two.record.id);
  assert.equal(two.record.values['子系统名称'], '停车收费系统+智汇云');
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 2);
});
test('并发新请求获得不同编号，同请求仅外部创建一次', async () => {
  const { service, base } = setup();
  const input = payload();
  const results = await Promise.all([service.create(input, 'actor'), service.create(input, 'actor'),
    service.create({ ...payload('00000000-0000-4000-8000-000000000002'), softwareType: '智汇云' }, 'actor')]);
  assert.equal(results[0].number, results[1].number);
  assert.notEqual(results[0].number, results[2].number);
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 2);
});
test('外部已写入但响应丢失后通过稳定编号恢复，改变同请求资料被拒绝', async () => {
  const { service, base } = setup();
  base.loseNextResponse();
  await assert.rejects(service.create(payload(), 'actor'), /response lost/);
  await assert.rejects(service.create({ ...payload(), note: 'changed' }, 'actor'), /已经改变/);
  const result = await service.create(payload(), 'actor');
  assert.equal(result.reused, true);
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 1);
});
test('响应丢失后的编号恢复保留后续核实与授权，不重复创建或覆盖合法结果', async () => {
  const { service, base, database, numbers } = setup();
  base.loseNextResponse();
  await assert.rejects(service.create(payload(), 'actor'), /response lost/);
  const row = [...base.rows.values()].find(item => item.record_id.startsWith('recCreated'));
  Object.assign(row.fields, {
    实例核实状态: '已核实', 业务系统parkcode: 'APPROVED-PARK-001', 授权有效期: '2027-12-31',
    备注: '后续核实已补充', 解决方案标签: ['出入口'],
  });
  const restarted = new SubsystemCreateService(base, new SubsystemNumberService(database), database);
  const result = await restarted.create(payload(), 'actor');
  assert.equal(result.reused, true);
  assert.equal(result.record.id, row.record_id);
  assert.equal(result.record.values['实例核实状态'], '已核实');
  assert.equal(result.record.values['业务系统parkcode'], 'APPROVED-PARK-001');
  assert.equal(result.record.values['授权有效期'], '2027-12-31');
  assert.equal(result.record.values['备注'], '后续核实已补充');
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 1);
  assert.equal(await numbers.reserve('create:actor:' + payload().requestId, 'actor'), result.number);
  await assert.rejects(service.create({ ...payload(), note: '换内容' }, 'actor'), /已经改变/);
});
test('响应丢失后编号查回仍拒绝项目或软件归属改变，不伪报原请求成功', async () => {
  for (const patch of [
    { 所属项目: ['recDifferent'] },
    { 软件系统: '人行门禁系统' },
    { 软件类型: '智汇云' },
    { 演示数据: true },
  ]) {
    const { service, base } = setup();
    base.loseNextResponse();
    await assert.rejects(service.create(payload(), 'actor'), /response lost/);
    const row = [...base.rows.values()].find(item => item.record_id.startsWith('recCreated'));
    Object.assign(row.fields, patch);
    await assert.rejects(service.create(payload(), 'actor'), /创建结果待核对/);
    assert.equal(base.calls.filter(call => call.operation === 'create').length, 1);
  }
});
test('真实项目、服务地址和软件组合在保存前校验，额外字段与手填名称被拒', async () => {
  const { service, base } = setup();
  for (const patch of [
    { projectId: 'recMissing' }, { softwareSystem: '车位引导系统' }, { solution: ['出入口', '充电'] },
    { name: '手工名称' }, { parkcode: '不收编码' }, { note: 'x'.repeat(2001) },
  ]) await assert.rejects(service.create({ ...payload(), ...patch }, 'actor'));
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 0);
});
test('编辑、变更项目和删除走 Base 正式档案并同步服务地址', async () => {
  const { service, manage, base } = setup();
  base.rows.set('recProject2', {
    record_id: 'recProject2',
    fields: { 项目名称: '新项目', 演示数据: false, 详细地址: '新项目地址', 签到经度: 114.1, 签到纬度: 22.6 },
  });
  const created = await service.create(payload(), 'actor', '操作人');
  const id = created.record.id;
  const updated = await manage.update(id, {
    projectId: 'recProject', address: '手改地址', longitude: 113.5, latitude: 23.5,
    softwareSystem: '停车收费系统', parkingSpaceCount: 100, channelCount: 2, softwareType: '智汇云',
  });
  assert.equal(updated.record.values['子系统名称'], '停车收费系统+智汇云');
  assert.equal(updated.record.values['服务地址'], '手改地址');
  assert.equal(updated.record.values['软件类型'], '智汇云');
  assert.equal(updated.record.values['经度'], 113.5);
  const changed = await manage.changeProject(id, { projectId: 'recProject2' });
  assert.deepEqual(changed.record.values['所属项目'], ['recProject2']);
  assert.deepEqual(changed.record.labels['所属项目'], ['新项目']);
  assert.equal(changed.record.values['服务地址'], '新项目地址');
  assert.equal(changed.record.values['经度'], 114.1);
  assert.equal(changed.record.values['纬度'], 22.6);
  assert.equal(changed.record.values['子系统名称'], '停车收费系统+智汇云');
  assert.deepEqual(await manage.remove(id), { success: true });
  assert.equal(base.calls.filter(call => call.operation === 'delete').length, 1);
  await assert.rejects(manage.update(id, {
    projectId: 'recProject', address: '', longitude: null, latitude: null,
    softwareSystem: '停车收费系统', parkingSpaceCount: 100, channelCount: 2, softwareType: '不存在',
  }), /不存在或不可编辑|软件类型/);
});
test('被工单或授权申请引用的子系统不能删除', async () => {
  const { service, manage, base, database } = setup();
  const created = await service.create(payload(), 'actor');
  const id = created.record.id;
  database.rows.set(JSON.stringify(['base:' + id]), { id: 'ticket-ref' });
  await assert.rejects(manage.remove(id), /已被交付工单关联/);
  database.rows.clear();
  database.rows.set('%' + id + '%', { id: 'license-ref' });
  await assert.rejects(manage.remove(id), /已被软件授权申请引用/);
  assert.equal(base.calls.filter(call => call.operation === 'delete').length, 0);
});
test('历史预留接口与新建共享持久化流水且按原标识幂等', async () => {
  const { service, base } = setup();
  base.rows.set('recHistorical', { record_id: 'recHistorical', fields: { 所属项目: ['recProject'], 演示数据: false } });
  const historical = await service.reserveHistorical({ recordIds: ['recHistorical'] }, 'actor');
  const again = await service.reserveHistorical({ recordIds: ['recHistorical', 'recHistorical'] }, 'actor');
  assert.deepEqual(historical, again);
  const created = await service.create(payload(), 'actor');
  assert.notEqual(historical.numbers.recHistorical, created.number);
  assert.match(historical.numbers.recHistorical, /000001$/);
  assert.match(created.number, /000002$/);
  await assert.rejects(service.reserveHistorical({ recordIds: ['recMissing'] }, 'actor'), /必须存在/);
});
test('项目候选真实目录含服务地址和经纬度供创建使用，不返回合同或虚拟项目', async () => {
  const { service } = setup();
  const options = await service.options({});
  assert.equal(options.readOnly, false);
  assert.deepEqual(options.projects.map(project => project.id), ['recProject']);
  assert.equal(options.projects[0].address, '隔离项目地址');
  assert.equal(options.projects[0].longitude, 113.264);
  assert.equal(options.projects[0].latitude, 23.132);
  assert.equal(options.softwareSystems.length, 4);
  assert.equal(options.solutions.length, 6);
  assert.equal(Object.hasOwn(options, 'contracts'), false);
});
test('编号月份使用中国时区，流水超过六位不截断，schema拒绝错误类别', () => {
  assert.equal(subsystemNumber(1000001, new Date('2026-11-30T18:00:00Z')), 'SYS-202612-1000001');
  assert.throws(() => subsystemNumber(Number.MAX_SAFE_INTEGER + 1));
  assert.equal(createSubsystemSchema.safeParse({ ...payload(), softwareSystem: '不存在' }).success, false);
  assert.equal(updateSubsystemSchema.safeParse({ ...payload() }).success, false);
});
test('批量历史预留仅一次事务且跨服务重启同键稳定', async () => {
  const { database, numbers } = setup();
  let transactions = 0;
  const native = database.transaction;
  database.transaction = run => { transactions++; return native(run); };
  const keys = Array.from({ length: 100 }, (_, index) => 'history:rec' + index);
  const result = await numbers.reserveMany(keys, 'actor');
  assert.equal(new Set(Object.values(result)).size, 100);
  assert.equal(transactions, 1);
  const restarted = new SubsystemNumberService(database);
  assert.deepEqual(await restarted.reserveMany(keys, 'actor'), result);
});
test('外部回读资料不相符不报告成功，不覆盖错误档案', async () => {
  const { service, base } = setup();
  const original = base.createOfficialSubsystem;
  base.createOfficialSubsystem = async (...args) => {
    const row = await original(...args);
    base.rows.get(row.record_id).fields['解决方案标签'] = ['充电'];
    return row;
  };
  await assert.rejects(service.create(payload(), 'actor'), /回读不一致/);
  assert.equal(base.calls.filter(call => call.operation === 'create').length, 1);
});
