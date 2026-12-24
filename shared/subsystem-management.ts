import { z } from 'zod';
import type { BusinessRecord } from './api.interface';

export const SOFTWARE_SYSTEM_OPTIONS = [
  '停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统',
] as const;
export type SoftwareSystem = (typeof SOFTWARE_SYSTEM_OPTIONS)[number];
export const SOFTWARE_TYPES_BY_SYSTEM: Record<SoftwareSystem, readonly string[]> = {
  停车收费系统: [
    '智汇云', 'ACMS', '智泊云', 'MQTT/嵌入式', '充电平台', '汇泽云', '通通系统',
    '定制固件三方系统', 'TCP对接三方系统', 'SDK对接三方系统',
  ],
  车位引导系统: ['MPGS', 'PGS-SCS', 'PGS', 'P600', 'P500'],
  路边停车系统: ['RPMS', '全域管理平台', '城市诱导'],
  人行门禁系统: ['本地门禁', '云门禁'],
};
export const SOLUTION_OPTIONS = ['出入口', '车位引导', '人行门禁', '充电', '城市停车', '其他'] as const;
export const SUBSYSTEM_NUMBER_PATTERN = /^SYS-\d{6}-\d{6,}$/;
export function subsystemDisplayName(softwareSystem: string, softwareType: string): string {
  const system = softwareSystem.trim();
  const type = softwareType.trim();
  if (system && type) return `${system}+${type}`;
  return system || type;
}

export const channelCountSchema = z.number().int('通道数须为正整数').positive('通道数须为正整数').max(1000, '通道数不能超过1000').nullable();
export const parkingSpaceCountSchema = z.number().int('车位数须为正整数').positive('车位数须为正整数').max(1000000, '车位数不能超过1000000').nullable();
export interface SubsystemCountRules {
  parkingSpaceCount: boolean;
  channelCount: boolean;
}
export const SUBSYSTEM_COUNT_RULES: Record<SoftwareSystem, SubsystemCountRules> = {
  停车收费系统: { parkingSpaceCount: true, channelCount: true },
  车位引导系统: { parkingSpaceCount: true, channelCount: false },
  路边停车系统: { parkingSpaceCount: true, channelCount: false },
  人行门禁系统: { parkingSpaceCount: false, channelCount: false },
};
export function subsystemCountRules(softwareSystem: string): SubsystemCountRules {
  return (SUBSYSTEM_COUNT_RULES as Record<string, SubsystemCountRules>)[softwareSystem] ??
    { parkingSpaceCount: false, channelCount: false };
}
export function subsystemChannelVisible(softwareSystem?: string | null): boolean {
  const system = softwareSystem ?? '';
  if (!system || !Object.prototype.hasOwnProperty.call(SUBSYSTEM_COUNT_RULES, system)) return true;
  return subsystemCountRules(system).channelCount;
}
export function normalizeSubsystemCounts(
  softwareSystem: string,
  counts: { parkingSpaceCount?: number | null; channelCount?: number | null },
): { parkingSpaceCount: number | null; channelCount: number | null } {
  const rules = subsystemCountRules(softwareSystem);
  return {
    parkingSpaceCount: rules.parkingSpaceCount ? counts.parkingSpaceCount ?? null : null,
    channelCount: rules.channelCount ? counts.channelCount ?? null : null,
  };
}
const subsystemContent = {
  channelCount: channelCountSchema.optional().default(null),
  parkingSpaceCount: parkingSpaceCountSchema.optional().default(null),
  projectId: z.string().regex(/^rec[a-zA-Z0-9]+$/, '请选择有效的关联项目'),
  address: z.string().trim().max(500, '服务地址最多500字').optional().default(''),
  longitude: z.number().finite().min(-180).max(180).nullable().optional().default(null),
  latitude: z.number().finite().min(-90).max(90).nullable().optional().default(null),
  softwareSystem: z.enum(SOFTWARE_SYSTEM_OPTIONS),
  softwareType: z.string().trim().min(1, '请选择软件类型').max(100),
};

function checkSubsystemContent(
  body: {
    longitude: number | null;
    latitude: number | null;
    channelCount: number | null;
    parkingSpaceCount: number | null;
    softwareSystem: SoftwareSystem;
    softwareType: string;
  },
  context: z.RefinementCtx,
) {
  if (!SOFTWARE_TYPES_BY_SYSTEM[body.softwareSystem].includes(body.softwareType)) {
    context.addIssue({ code: 'custom', path: ['softwareType'], message: '软件类型不属于所选软件系统' });
  }
  if ((body.longitude === null) !== (body.latitude === null)) {
    context.addIssue({ code: 'custom', path: ['longitude'], message: '经纬度需要同时填写' });
  }
}

function checkSubsystemCounts(
  body: { softwareSystem: SoftwareSystem; parkingSpaceCount: number | null; channelCount: number | null },
  context: z.RefinementCtx,
) {
  const rules = subsystemCountRules(body.softwareSystem);
  if (rules.parkingSpaceCount && body.parkingSpaceCount == null)
    context.addIssue({ code: 'custom', path: ['parkingSpaceCount'], message: '请填写车位数' });
  if (rules.channelCount && body.channelCount == null)
    context.addIssue({ code: 'custom', path: ['channelCount'], message: '停车收费系统请填写通道数' });
}
export const createSubsystemBaseSchema = z.object({
  requestId: z.string().uuid(),
  ...subsystemContent,
  solution: z.union([z.enum(SOLUTION_OPTIONS), z.literal('')]).optional().default(''),
  note: z.string().trim().max(2000, '备注最多2000字').optional().default(''),
}).strict().superRefine(checkSubsystemContent).superRefine(checkSubsystemCounts);
export const createSubsystemSchema = createSubsystemBaseSchema
  .transform(value => ({
    ...value,
    ...normalizeSubsystemCounts(value.softwareSystem, value),
    name: subsystemDisplayName(value.softwareSystem, value.softwareType),
  }));
export type CreateSubsystemRequest = z.input<typeof createSubsystemSchema>;
export type ValidCreateSubsystemRequest = z.output<typeof createSubsystemSchema>;

const existingSubsystemBase = z.object(subsystemContent).strict().superRefine(checkSubsystemContent);
export const existingSubsystemSchema = existingSubsystemBase
  .transform(value => ({ ...value, name: subsystemDisplayName(value.softwareSystem, value.softwareType) }));
export const updateSubsystemSchema = existingSubsystemBase.superRefine(checkSubsystemCounts)
  .transform(value => ({
    ...value,
    ...normalizeSubsystemCounts(value.softwareSystem, value),
    name: subsystemDisplayName(value.softwareSystem, value.softwareType),
  }));
export type UpdateSubsystemRequest = z.input<typeof updateSubsystemSchema>;
export type ValidUpdateSubsystemRequest = z.output<typeof updateSubsystemSchema>;

export const changeSubsystemProjectSchema = z.object({
  projectId: subsystemContent.projectId,
  address: z.string().trim().min(1, '请填写服务地址').max(500, '服务地址最多500字').optional(),
  longitude: z.number().finite().min(-180).max(180).nullable().optional(),
  latitude: z.number().finite().min(-90).max(90).nullable().optional(),
}).strict().superRefine((body, context) => {
  const longitude = body.longitude ?? null;
  const latitude = body.latitude ?? null;
  if ((longitude === null) !== (latitude === null)) {
    context.addIssue({ code: 'custom', path: ['longitude'], message: '经纬度需要同时填写' });
  }
});
export type ChangeSubsystemProjectRequest = z.input<typeof changeSubsystemProjectSchema>;

export interface SubsystemProjectOption {
  id: string;
  name: string;
  number?: string;
  address?: string;
  longitude?: number | null;
  latitude?: number | null;
}
export interface SubsystemCreateOptions {
  projects: SubsystemProjectOption[];
  hasMore: boolean;
  nextCursor?: string;
  softwareSystems: typeof SOFTWARE_SYSTEM_OPTIONS;
  softwareTypes: typeof SOFTWARE_TYPES_BY_SYSTEM;
  solutions: typeof SOLUTION_OPTIONS;
  readOnly: false;
}
export interface SubsystemCreateResult {
  requestId: string;
  number: string;
  record: BusinessRecord;
  reused: boolean;
}
export interface SubsystemMutationResult {
  record: BusinessRecord;
}
