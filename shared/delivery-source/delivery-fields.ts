import { canonicalDebugModeSchema, type DebugMode } from './debug-mode';
import { z } from 'zod';
import { subsystemReference } from './subsystem-association';
import { erpContractSourceSchema } from './erp-contract-source';

export const SERVICE_LEVELS = ['SLA-A', 'SLA-B', 'SLA-C'] as const;

export const ACCEPTANCE_REQUIREMENTS = [
  'online',
  'offline_customer',
  'offline_ours',
  'none',
] as const;
export type AcceptanceRequirement = (typeof ACCEPTANCE_REQUIREMENTS)[number];
export const ACCEPTANCE_REQUIREMENT_LABELS: Record<AcceptanceRequirement, string> = {
  online: '线上验收',
  offline_customer: '线下验收-客户模板',
  offline_ours: '线下验收-我方模板',
  none: '无需验收',
};

const optionalId = z.union([z.uuid(), z.literal('')]);
const optionalTime = z
  .string()
  .refine((value: string) => value === '' || Number.isFinite(Date.parse(value)), '时间格式不正确');

export const contractDeliverySourceSchema = z
  .object({
    erpSource: erpContractSourceSchema.optional(),
    /** ERP 订单交货地点（CRM_Contract.F_ora_Remarks1），新建工单服务地址默认值。 */
    deliveryAddress: z.string().trim().max(500).default(''),
    salesUserId: z.string().trim().max(100).default(''),
    /** ERP 订单的销售员姓名（无平台账号，仅有姓名；展示优先于 salesUserId）。 */
    salesName: z.string().trim().max(100).default(''),
    /** 销售员移动电话（合同 FSalerId → BD_Saler 员工编码 → DB_Person.FMobile）。 */
    salesPhone: z.string().trim().max(50).default(''),
    serviceLevel: z.string().trim().max(100).default(''),
    surveyTicketNo: z.string().trim().max(64).default(''),
    acceptanceRequirement: z.enum(ACCEPTANCE_REQUIREMENTS).nullable().default(null),
    materialList: z.string().max(40000).default(''),
    materialOrderNo: z.string().trim().max(100).default(''),
    materialRows: z
      .array(
        z
          .object({
            /** ERP 合同明细物料编码；旧结构沿用此字段名。 */
            serviceMaterialCode: z.string().trim().max(100).default(''),
            /** ERP 合同明细物料名称；旧结构沿用此字段名。 */
            materialList: z.string().trim().min(1).max(4000),
            /** ERP 合同明细产品类型（服务/标准产品/套件父项/套件子项）。 */
            productType: z.string().trim().max(50).default(''),
            /** ERP 合同明细规格型号。 */
            specification: z.string().trim().max(200).default(''),
            /** ERP 合同明细销售数量。 */
            quantity: z.number().finite().nullable().default(null),
          })
          .strict(),
      )
      .max(5000)
      .default([]),
    surveyAttachmentNo: z.string().trim().max(64).default(''),
    surveyAttachments: z
      .array(
        z
          .object({
            name: z.string().min(1).max(255),
            url: z
              .url()
              .refine((value) => /^https?:\/\//i.test(value), '附件地址必须为HTTP或HTTPS'),
          })
          .strict(),
      )
      .max(100)
      .default([]),
  })
  .strict();
export type ContractDeliverySource = z.infer<typeof contractDeliverySourceSchema>;

export const deliveryFieldValuesSchema = z
  .object({
    manualSource: contractDeliverySourceSchema.optional(),
    serviceLevel: z.enum(['', ...SERVICE_LEVELS]).default(''),
    orderNo: z.string().trim().max(100).default(''),
    projectManagerStaffId: optionalId.default(''),
    province: z.string().trim().max(32).default(''),
    city: z.string().trim().max(32).default(''),
    district: z.string().trim().max(32).default(''),
    town: z.string().trim().max(64).default(''),
    serviceAddress: z.string().trim().max(255).default(''),
    longitude: z.number().finite().min(-180).max(180).nullable().default(null),
    latitude: z.number().finite().min(-90).max(90).nullable().default(null),
    operatorInfo: z.string().trim().max(2000).default(''),
    operatorPhone: z.string().trim().max(100).default(''),
    /** 现场联系人档案 id：来源为联系人档案（Base 记录 id 或本地 uuid）。 */
    parkingContactId: z.string().trim().max(100).default(''),
    parkingContact: z.string().trim().max(100).default(''),
    parkingContactPhone: z.string().trim().max(100).default(''),
    plannedConstructionStart: optionalTime.default(''),
    plannedConstructionEnd: optionalTime.default(''),
    constructionStaffId: optionalId.default(''),
    debugStaffId: optionalId.default(''),
    /** 服务商确认页填写的「施工交底资料」历史单值（2026-12-15 由「施工项目清单」改名；兼容历史工单）。 */
    constructionProjectList: z.string().trim().max(200).default(''),
    constructionProjectListUrl: z.union([z.url({ protocol: /^https?$/ }).max(3000), z.literal('')]).default(''),
    /** 服务商确认页填写的「施工交底资料」多选清单（2026-12-18 起支持多选；旧单值字段保留读取历史工单）。 */
    constructionProjectLists: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(200),
            url: z
              .string()
              .trim()
              .min(1)
              .max(3000)
              .refine((value: string) => /^https?:\/\//i.test(value), '交底资料链接格式不正确'),
          })
          .strict(),
      )
      .max(20)
      .default([]),
    /** 服务商确认页/调试转派填写的「调试交底资料」（历史单值字段保留兼容；当前使用下方多选清单）。 */
    debugProjectList: z.string().trim().max(200).default(''),
    debugProjectListUrl: z.union([z.url({ protocol: /^https?$/ }).max(3000), z.literal('')]).default(''),
    /** 外部调试转派填写的「调试交底资料」多选清单（2026-12-18 起支持多选；旧单值字段保留读取历史工单）。 */
    debugProjectLists: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(200),
            url: z
              .string()
              .trim()
              .min(1)
              .max(3000)
              .refine((value: string) => /^https?:\/\//i.test(value), '交底资料链接格式不正确'),
          })
          .strict(),
      )
      .max(20)
      .default([]),
    /** 协助调试服务商：在工单调试执行页指派后回填工单并通知本人；与调试服务商并行，不改变调试服务商语义。 */
    assistDebugStaffId: optionalId.default(''),
    /** 服务商确认页填写的「施工清单」飞书在线文档链接，点击可直接查看。 */
    constructionChecklistUrl: z
      .string()
      .trim()
      .max(3000)
      .default('')
      .refine((v) => !v || /^https?:\/\//i.test(v), '施工清单请填写 http(s) 链接'),
    constructionDraft: z
      .object({
        procedureName: z.string().max(200).optional(),
        actionName: z.string().max(500).optional(),
        actionResult: z.string().max(50).optional(),
        workMinutes: z.string().max(20).optional(),
        photos: z.string().max(40000).optional(),
        note: z.string().max(4000).optional(),
      })
      .strict()
      .optional(),
    serviceMaterialCode: z.string().trim().max(100).default(''),
    subsystemIds: z.array(subsystemReference).max(100).default([]),
    subsystemCounts: z
      .array(
        z
          .object({
            subsystemId: subsystemReference,
            carparkCount: z.number().int().nonnegative().nullable(),
            channelCount: z.number().int().nonnegative().nullable(),
            parkingSpaceCount: z.number().int().nonnegative().nullable().optional(),
          })
          .strict(),
      )
      .max(100)
      .default([]),
    acceptanceFiles: z
      .array(
        z
          .object({
            name: z.string().min(1).max(255),
            url: z
              .string()
              .min(1)
              .max(3000)
              .refine(
                (value: string) =>
                  /^https?:\/\//i.test(value) || (value.startsWith('/') && !value.startsWith('//')),
                '附件地址格式不正确',
              ),
            filePath: z.string().max(2000),
          })
          .strict(),
      )
      .max(30)
      .default([]),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.plannedConstructionStart &&
      value.plannedConstructionEnd &&
      Date.parse(value.plannedConstructionEnd) < Date.parse(value.plannedConstructionStart)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['plannedConstructionEnd'],
        message: '预期施工结束时间不能早于开始时间',
      });
    }
    if ((value.latitude === null) !== (value.longitude === null)) {
      context.addIssue({ code: 'custom', path: ['longitude'], message: '经纬度需要同时填写' });
    }
    if (new Set(value.subsystemIds).size !== value.subsystemIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['subsystemIds'],
        message: '不能重复关联同一子系统',
      });
    }
  });
export type DeliveryFieldValues = z.infer<typeof deliveryFieldValuesSchema>;

export const editableDeliveryFieldValuesSchema = deliveryFieldValuesSchema;

export const manualDeliveryCreateSchema = z
  .object({
    contractId: z.uuid('请选择销售合同'),
    projectId: z.union([z.uuid(),z.literal('')]).optional(),
    /** 关联订单已从创建页移除：可缺省，服务端自动从合同行带出。 */
    orderNo: z.string().trim().max(100).optional(),
    /** 请求级选址来源，不写入 values 或数据库。缺省兼容手输地址。 */
    addressSource: z.enum(['map', 'text']).optional(),
    needConstruction: z.boolean(),
    debugMode: canonicalDebugModeSchema,
    source: contractDeliverySourceSchema.pick({
      salesUserId: true,
      salesName: true,
      serviceLevel: true,
      surveyTicketNo: true,
      acceptanceRequirement: true,
    }).extend({serviceLevel:z.enum(['', ...SERVICE_LEVELS]).default('')}),
    values: deliveryFieldValuesSchema,
  })
  .strict()
  .superRefine((body, context) => {
    const required: Array<[string, string, Array<string>]> = [
      [body.source.salesUserId || body.source.salesName, '销售员', ['source', 'salesUserId']],
      [body.values.province, '省', ['values', 'province']],
      [body.values.city, '市', ['values', 'city']],
      [body.values.district, '区', ['values', 'district']],
      [body.values.serviceAddress, '详细地址', ['values', 'serviceAddress']],
      [body.values.parkingContact, '现场联系人', ['values', 'parkingContact']],
      [body.values.parkingContactPhone, '现场联系人联系方式', ['values', 'parkingContactPhone']],
    ];
    for (const [value, label, path] of required)
      if (!value.trim()) context.addIssue({ code: 'custom', path, message: '请填写' + label });
    if (body.values.longitude === null || body.values.latitude === null)
      context.addIssue({
        code: 'custom',
        path: ['values', 'longitude'],
        message: '请通过地图选择服务地址经纬度',
      });
    if (body.needConstruction) {
      for (const key of ['plannedConstructionStart', 'plannedConstructionEnd'] as const)
        if (!body.values[key])
          context.addIssue({
            code: 'custom',
            path: ['values', key],
            message:
              key === 'plannedConstructionStart'
                ? '请填写预期施工开始时间'
                : '请填写预期施工结束时间',
          });
    }
    if (body.values.constructionStaffId)
      context.addIssue({
        code: 'custom',
        path: ['values', 'constructionStaffId'],
        message: '施工服务商由外部派单后回填，不能在创建时指定',
      });
    if (body.values.debugStaffId)
      context.addIssue({
        code: 'custom',
        path: ['values', 'debugStaffId'],
        message: '调试服务商在工单创建后回填，不能在创建时指定',
      });
    if (body.values.assistDebugStaffId)
      context.addIssue({
        code: 'custom',
        path: ['values', 'assistDebugStaffId'],
        message: '协助调试服务商在工单创建后回填，不能在创建时指定',
      });
    if (
      body.values.subsystemIds.length ||
      body.values.subsystemCounts.length ||
      body.values.acceptanceFiles.length ||
      body.values.constructionDraft
    )
      context.addIssue({
        code: 'custom',
        path: ['values', 'subsystemIds'],
        message: '请创建工单后再填写节点执行资料',
      });
  })
  .transform(body => ({
    ...body,
    values: {
      ...body.values,
      // 运营/使用方只有在现场联系人来自后台联系人档案时才可随联系人带入；
      // 新建联系人先落联系人档案，运营/使用方在关联项目页填写后再回写所属单位。
      operatorInfo: body.values.parkingContactId ? body.values.operatorInfo : '',
    },
  }));
export type ManualDeliveryCreate = z.infer<typeof manualDeliveryCreateSchema>;
export interface DeliveryCreateContext {
  contractId: string;
  contractNo: string;
  projectId: string | null;
  orderNo: string | null;
  needConstruction: boolean;
  debugMode: DebugMode;
  source: ContractDeliverySource;
}
export interface DeliveryProjectManager {
  gridId: string | null;
  staffId: string | null;
  staffName: string | null;
}

export interface DeliverySubsystem {
  number?: string;
  softwareSystem?: string;
  solutionTags?: string[];
  /** Historical classification is retained only to compare or render existing execution. */
  legacyPhotoCategories?: string[];
  source?: 'base' | 'legacy';
  missingFields?: string[];
  sourceParkcode?: string | null;
  photoCategories?: string[];
  createdAt: string;
  id: string;
  name: string;
  projectId: string;
  contractId: string;
  productType: string;
  systemSoftware: string;
  parkcode: string | null;
  authorizationTime: string | null;
  carparkCount: number | null;
  channelCount: number | null;
  parkingSpaceCount?: number | null;
  address: string | null;
}

export const createDeliverySubsystemSchema = z
  .object({
    name: z.string().trim().min(1, '子系统名称不能为空').max(200),
    productType: z.string().trim().min(1, '请选择产品类型').max(100),
    systemSoftware: z.string().trim().min(1, '请填写系统软件').max(100),
    parkcode: z.string().trim().max(100).default(''),
    authorizationTime: z.string().trim().max(200).default(''),
  })
  .strict();
export type CreateDeliverySubsystemRequest = z.infer<typeof createDeliverySubsystemSchema>;

export interface DeliveryFieldDocument {
  /** Shared read-only projection; existing clients remain compatible. */
  readonlyDetails?: import('./readonly-details').DeliveryReadonlyDetails;
  ticketId: string;
  revision: number;
  contractId: string | null;
  contractNo: string | null;
  contractName?: string | null;
  projectId: string | null;
  projectName: string | null;
  projectAddress: string | null;
  projectManagerName: string | null;
  /** Resolved display name for authorized detail clients without the user directory UI. */
  salesDisplayName?: string | null;
  erpOrderNo: string | null;
  needConstruction: boolean | null;
  debugMode: string | null;
  surveyTicketNo: string | null;
  materialRows: ContractDeliverySource['materialRows'];
  surveyAttachments: ContractDeliverySource['surveyAttachments'];
  source: ContractDeliverySource;
  values: DeliveryFieldValues;
  providerStaffNames: {
    constructionStaffName: string | null;
    debugStaffName: string | null;
    assistDebugStaffName: string | null;
    constructionTeamName: string | null;
    constructionContactPhone: string | null;
    debugTeamName: string | null;
    debugContactPhone: string | null;
    debugExternal: boolean;
  };
  constructionTransferState: {
    canTransfer: boolean;
    reason: string;
  };
  /** PC detail action visibility calculated by the backend for the current operator. */
  availableActions?: string[];
  /** 当前操作人按角色权限可编辑的字段；缺省表示无可编辑字段。 */
  editableFields?: import('./ticket-edit-permissions').DeliveryEditableField[];
  subsystems: DeliverySubsystem[];
  missingFields: string[];
}

export interface DeliveryFieldOptions {
  staff: { id: string; name: string }[];
}

export interface SaveDeliveryFieldsRequest {
  revision: number;
  values: DeliveryFieldValues;
  addressSource?: 'map' | 'text';
}

/** Read-time conversion only; empty legacy rows remain visibly incomplete. */
export function readContractDeliverySource(value: unknown): ContractDeliverySource {
  const parsed = contractDeliverySourceSchema.safeParse(value ?? {});
  if (!parsed.success) throw new Error('合同交付来源字段格式不正确');
  return parsed.data;
}

export function readDeliveryFieldValues(value: unknown): DeliveryFieldValues {
  const parsed = deliveryFieldValuesSchema.safeParse(value ?? {});
  if (!parsed.success) throw new Error('交付工单字段格式不正确');
  return parsed.data;
}

export interface BriefingFileRef {
  name: string;
  url: string;
}

/** 施工交底资料读取：优先多选清单，历史工单回退旧单值字段。 */
export function resolveConstructionBriefingFiles(values: {
  constructionProjectList?: string | null;
  constructionProjectListUrl?: string | null;
  constructionProjectLists?: BriefingFileRef[] | null;
}): BriefingFileRef[] {
  const selected = (values.constructionProjectLists ?? []).filter((item) => item.name.trim());
  if (selected.length) return selected;
  const name = values.constructionProjectList?.trim() ?? '';
  const rawUrl = values.constructionProjectListUrl?.trim() ?? '';
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  if (!name && !url) return [];
  return [{ name: name || '点击查看文档', url }];
}

/** 调试交底资料读取：优先多选清单，历史工单回退旧单值字段。 */
export function resolveDebugBriefingFiles(values: {
  debugProjectList?: string | null;
  debugProjectListUrl?: string | null;
  debugProjectLists?: BriefingFileRef[] | null;
}): BriefingFileRef[] {
  const selected = (values.debugProjectLists ?? []).filter((item) => item.name.trim());
  if (selected.length) return selected;
  const name = values.debugProjectList?.trim() ?? '';
  const rawUrl = values.debugProjectListUrl?.trim() ?? '';
  const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
  if (!name && !url) return [];
  return [{ name: name || '点击查看文档', url }];
}
