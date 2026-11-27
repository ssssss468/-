import test from 'node:test';
import assert from 'node:assert/strict';
import { date, effectiveStatus, ids, projectRow, text, validateValues } from '../server/modules/service-center/base-value.ts';

const current = { '所属项目': ['recProject'], '运营／使用方': ['recParty'], '关系确认状态': '有效' };
test('有效期按上海自然日判断，结束日当天有效', () => {
  assert.equal(date(Date.parse('2026-11-26T16:00:00Z')), '2026-11-27');
  assert.equal(effectiveStatus({ ...current, '生效日期': '2026-11-27', '结束日期': '2026-11-27' }, true, '2026-11-27'), '当前有效');
  assert.equal(effectiveStatus({ ...current, '生效日期': '2026-11-28' }, true, '2026-11-27'), '未生效');
  assert.equal(effectiveStatus({ ...current, '结束日期': '2026-11-26' }, true, '2026-11-27'), '已结束');
});
test('未明确确认、无效档案和缺失或多项目关系不会进入有效名单', () => {
  assert.equal(effectiveStatus({ ...current, '关系确认状态': '待核实' }, true, '2026-11-27'), '待核实');
  assert.equal(effectiveStatus(current, false, '2026-11-27'), '待核实');
  assert.equal(effectiveStatus({ ...current, '所属项目': [] }, true, '2026-11-27'), '待核实');
  assert.equal(effectiveStatus({ ...current, '所属项目': ['recOne', 'recTwo'] }, true, '2026-11-27'), '待核实');
  assert.equal(effectiveStatus({ ...current, '运营／使用方': ['recOne', 'recTwo'] }, true, '2026-11-27'), '待核实');
});
test('停用优先退出名单，日期倒置单独提示，空日期不猜起点', () => {
  assert.equal(effectiveStatus({ ...current, '关系确认状态': '停用' }, true, '2026-11-27'), '已结束');
  assert.equal(effectiveStatus({ ...current, '生效日期': '2026-12-01', '结束日期': '2026-11-01' }, true, '2026-11-27'), '日期异常');
  assert.equal(effectiveStatus(current, true, '2026-11-27'), '当前有效');
});
test('联系人关系采用相同有效性规则', () => {
  const contact = { '所属项目': [{ id: 'recProject' }], '联系人': ['recPerson'], '关系确认状态': ['有效'] };
  assert.equal(effectiveStatus(contact, true, '2026-11-27'), '当前有效');
  assert.equal(effectiveStatus(contact, false, '2026-11-27'), '待核实');
});
test('兼容富文本、双向关联以及空值，避免[object Object]泄漏', () => {
  assert.equal(text([{ text: '甲' }, { text: '乙' }]), '甲、乙');
  assert.deepEqual(ids([{ record_ids: ['recAlpha', 'recBeta'] }]), ['recAlpha', 'recBeta']);
  assert.deepEqual(ids({ link_record_ids: ['recAlpha', 'recBeta'] }), ['recAlpha', 'recBeta']);
  assert.deepEqual(ids({ link_record_ids: null }), []);
  assert.equal(effectiveStatus({ '所属项目': { link_record_ids: ['recProject'] }, '运营／使用方': { link_record_ids: ['recParty'] }, '关系确认状态': '有效' }, true, '2026-11-27'), '当前有效');
  assert.equal(text(null), '');
});
const definition = { key: 'parties', label: '单位', nameField: '名称', description: '', columns: [], fields: [
  { key: '名称', label: '名称', type: 'text', required: true },
  { key: '状态', label: '状态', type: 'select', options: ['有效', '停用'] },
  { key: '负责人', label: '负责人', type: 'link', multiple: false, target: 'staff' },
  { key: '开始', label: '开始', type: 'date' },
] };
test('业务DTO只暴露白名单，不返回迁移字段或辅助公式', () => {
  const dto = projectRow({ record_id: 'recUnit', fields: { '名称': [{ text: '单位甲' }], '迁移来源键': 'private', '状态': ['有效'] } }, definition);
  assert.equal(dto.name, '单位甲');
  assert.equal(dto.values['名称'], '单位甲');
  assert.equal(dto.values['迁移来源键'], undefined);
  assert.deepEqual(Object.keys(dto.values), ['名称', '状态', '负责人', '开始']);
});
test('写入拒绝额外字段、无效选项及多默认负责人', () => {
  assert.throws(() => validateValues(definition, { '迁移来源键': 'bad' }, false), /不能修改字段/);
  assert.throws(() => validateValues(definition, { '状态': '未知' }, false), /选项无效/);
  assert.throws(() => validateValues(definition, { '负责人': ['recOne', 'recTwo'] }, false), /一条有效档案/);
  assert.throws(() => validateValues(definition, { '名称': '' }, true), /请填写名称/);
  assert.throws(() => validateValues(definition, { '开始': '2026-02-30' }, false), /日期无效/);
  assert.deepEqual(validateValues(definition, { '名称': ' 单位甲 ', '负责人': ['recOne'] }, true), { '名称': '单位甲', '负责人': ['recOne'] });
});
