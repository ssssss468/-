import type {
  EntityDefinition,
  EntityKey,
  FieldDefinition,
} from '@shared/api.interface';
import { AFTER_SALES_OWNER_LABELS, PROJECT_SERVICE_STATES } from '@shared/api.interface';
const field = (
  key: string,
  type: FieldDefinition['type'] = 'text',
  extra: Partial<FieldDefinition> = {},
): FieldDefinition => ({ key, label: key, type, ...extra });
const link = (
  key: string,
  target: EntityKey,
  multiple = false,
): FieldDefinition => field(key, 'link', { target, multiple });
const state = (): FieldDefinition =>
  field('状态', 'select', { options: ['有效', '停用'], required: true });
export const BASE_TOKEN = 'BmOzb7BCTaqLOosyCTecMi2Enkh';
export const TABLES: Record<EntityKey, string> = {
  projects: 'tbl9nf9AznlIrZZZ',
  parties: 'tblVRoKZn1B9iv6f',
  contacts: 'tblFpJpLeGoE2yUE',
  providers: 'tblzYcMGnfCsgFfR',
  staff: 'tblJXWZCI0P0VaWE',
  grids: 'tblCYMNvjCMYCSG7',
  partyRelations: 'tblKnDBkzkhclDj2',
  contactRelations: 'tbleQBcLbvm9NY7V',
};
const relationship: FieldDefinition[] = [
  field('关系确认状态', 'select', {
    required: true,
    options: ['有效', '待核实', '停用'],
  }),
  field('生效日期', 'date'),
  field('结束日期', 'date'),
  field('变更说明', 'textarea'),
];
export const ENTITIES: EntityDefinition[] = [
  {
    key: 'projects',
    label: '项目档案',
    nameField: '项目名称',
    description: '找到项目，了解当前服务对象与执行安排',
    columns: [
      '项目编号',
      '详细地址',
      '项目状态',
      '所属服务网格',
      '默认接单负责人',
    ],
    fields: [
      field('项目名称', 'text', { required: true }),
      field('项目编号', 'text', { readOnly: true }),
      field('项目状态', 'select', {
        options: [...PROJECT_SERVICE_STATES], readOnly: true,
      }),
      field('详细地址', 'textarea', { required: true }),
      field('省', 'text', { readOnly: true }),
      field('市', 'text', { readOnly: true }),
      field('区／县', 'text', { readOnly: true }),
      field('所属服务网格', 'link', { target: 'grids', readOnly: true }),
      link('项目指定接单负责人', 'staff'),
      field('默认接单负责人', 'link', { target: 'staff', readOnly: true }),
      field('接单责任归属', 'select', {
        label: '售后责任归属',
        options: ['我方网格负责', '服务商负责', '待核实'],
        optionLabels: AFTER_SALES_OWNER_LABELS,
      }),
      link('售后负责经销商', 'providers'),
      field('接单负责人来源', 'text', { readOnly: true }),
      field('关联服务商', 'link', { target: 'providers', multiple: true, readOnly: true, secondary: true }),
      field('备注', 'textarea', { secondary: true }),
    ],
  },
  {
    key: 'parties',
    label: '运营／使用方',
    nameField: '主体名称',
    description: '实际使用和运营管理项目的单位',
    columns: ['统一社会信用代码', '地址', '状态'],
    fields: [
      field('主体名称', 'text', { required: true }),
      field('统一社会信用代码'),
      field('地址', 'textarea'),
      state(),
      field('备注', 'textarea'),
      field('CRM客户ID', 'text', { secondary: true }),
    ],
  },
  {
    key: 'contacts',
    label: '联系人',
    nameField: '姓名',
    description: '维护人员资料；项目职责及有效期在项目中设置',
    columns: ['电话', '所属单位', '状态'],
    fields: [
      field('姓名', 'text', { required: true }),
      field('电话'),
      link('所属单位', 'parties'),
      state(),
      field('备注', 'textarea'),
      field('CRM联系人ID', 'text', { secondary: true }),
    ],
  },
  {
    key: 'providers',
    label: '服务商',
    nameField: '服务商名称',
    description: '施工、调试和售后协作单位',
    columns: ['联系人', '对接电话', '默认接单负责人', '准入状态'],
    fields: [
      field('服务商名称', 'text', { required: true }),
      field('联系人', 'text'),
      link('默认接单负责人', 'staff'),
      field('承接类型', 'multiSelect', {
        options: ['施工', '调试', '维保', '巡检', '维修'],
      }),
      field('对接电话'),
      field('准入状态', 'select', {
        options: ['待准入', '已准入', '暂停合作'],
      }),
      link('服务区域', 'grids', true),
      field('备注', 'textarea'),
    ],
  },
  {
    key: 'staff',
    label: '服务人员',
    nameField: '姓名',
    description: '我方网格员及服务商项目服务人员',
    columns: ['电话', '人员类型', '来源', '所属服务商', '状态'],
    fields: [
      field('姓名', 'text', { required: true }),
      field('电话'),
      field('人员类型', 'select', { options: ['内部', '外部'] }),
      field('来源', 'text', { readOnly: true }),
      link('所属服务商', 'providers'),
      field('所属部门'),
      field('状态', 'select', {
        options: ['在岗', '休假', '停用'],
        required: true,
      }),
      field('备注', 'textarea'),
    ],
  },
  {
    key: 'grids',
    label: '服务网格',
    nameField: '网格名称',
    description: 'CRM统一维护，艾服务引用查看',
    columns: ['地域范围', '网格负责人', '状态'],
    fields: [
      field('网格名称'),
      field('网格编号'),
      field('地域范围'),
      field('省'),
      field('市'),
      field('区／县'),
      link('网格负责人', 'staff', true),
      link('协作人员', 'staff', true),
      state(),
      field('所属镇街'),
      field('CRM同步状态'),
      field('最近同步时间'),
      field('CRM来源链接'),
    ],
  },
  {
    key: 'partyRelations',
    label: '运营／使用方关系',
    nameField: '关系名称',
    description: '记录负责范围和关系有效期',
    columns: ['运营／使用方', '负责范围', '生效日期', '结束日期'],
    fields: [
      link('所属项目', 'projects'),
      { ...link('运营／使用方', 'parties'), required: true },
      field('负责范围'),
      ...relationship,
    ],
  },
  {
    key: 'contactRelations',
    label: '项目联系人关系',
    nameField: '关系名称',
    description: '记录联系人在本项目的职责和有效期',
    columns: ['联系人', '联系电话', '项目职责', '客户项目管理员'],
    fields: [
      link('所属项目', 'projects'),
      { ...link('联系人', 'contacts'), required: true },
      link('对接运营／使用方', 'parties'),
      field('项目职责', 'multiSelect', {
        options: [
          '运营联系人',
          '使用方联系人',
          '现场联系人',
          '报修联系人',
          '验收联系人',
          '服务商对接人',
          '技术联系人',
          '其他',
        ],
      }),
      field('允许提单', 'checkbox'),
      field('客户项目管理员', 'checkbox'),
      field('客户提单联系人称呼'),
      ...relationship,
    ],
  },
];
export function definition(key: EntityKey): EntityDefinition {
  const value = ENTITIES.find((entity: EntityDefinition) => entity.key === key);
  if (!value) throw new Error('Unknown entity');
  return value;
}
