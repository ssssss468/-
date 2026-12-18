require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
function repository(callLarkJson) {
  const filename = path.resolve(__dirname, '../dist/server/modules/service-center/base.repository.js');
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const native = loaded.require.bind(loaded);
  loaded.require = id => id.endsWith('/lark-openapi') ? { callLarkJson } : native(id);
  loaded._compile(fs.readFileSync(filename, 'utf8'), filename);
  return loaded.exports.BaseRepository;
}
const input = () => ({
  子系统编号: 'SYS-202612-000001', 业务系统名称: 'SYS-202612-000001',
  软件系统: '停车收费系统', 软件类型: 'ACMS', 所属项目: ['recProject'],
  解决方案标签: [], 备注: '', 实例核实状态: '待核实', 演示数据: false,
});
test('Base窄创建只写允许字段，使用稳定独立client_token，禁止授权及手工名称', async () => {
  const requests = [];
  const BaseRepository = repository(async (_meta, execute) => execute({
    request: async request => { requests.push(request); return { data: { records: [{ record_id: 'recCreated', fields: request.data.records[0].fields }] } }; },
  }));
    const base = new BaseRepository();
    base.configured = () => true;
    const one = await base.createOfficialSubsystem(input(), 'same-request');
    await base.createOfficialSubsystem(input(), 'same-request');
    await base.createOfficialSubsystem({ ...input(), 子系统编号: 'SYS-202612-000002', 业务系统名称: 'SYS-202612-000002' }, 'another-request');
    assert.equal(one.record_id, 'recCreated');
    assert.equal(requests[0].params.client_token, requests[1].params.client_token);
    assert.notEqual(requests[0].params.client_token, requests[2].params.client_token);
    assert(requests.every(request => request.url.includes('/tbloAMJfYOKuXrxI/records/batch_create')));
    for (const patch of [{ 业务系统parkcode: 'forged' }, { 授权有效期: '2027-01-01' }, { 业务系统名称: 'manual-name' }, { 解决方案标签: ['出入口', '充电'] }, { 演示数据: true }]) {
      await assert.rejects(base.createOfficialSubsystem({ ...input(), ...patch }, 'invalid'));
    }
    assert.equal(requests.length, 3);
});
test('schema断言读取正式软件系统单选枚举，缺字段或不完整分页拒绝', async () => {
  const fields = [
    { field_name: '子系统编号', type: 1 },
    { field_name: '软件系统', type: 3, property: { options: ['停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统'].map(name => ({ name })) } },
  ];
  let data = { items: fields, has_more: false };
  const BaseRepository = repository(async (_meta, execute) => execute({ bitable: { appTableField: { list: async () => ({ data }) } } }));
    const base = new BaseRepository();
    await base.assertSubsystemCreateSchema();
    data = { items: fields.slice(0, 1), has_more: false };
    await assert.rejects(base.assertSubsystemCreateSchema(), /字段未就绪/);
    data = { items: fields, has_more: true };
    await assert.rejects(base.assertSubsystemCreateSchema(), /读取不完整/);
});
