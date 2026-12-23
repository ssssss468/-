import { z } from 'zod';
import { createSubsystemBaseSchema, normalizeSubsystemCounts, subsystemDisplayName, type SubsystemCreateResult } from './subsystem-management';
import type { ProjectAddressResolution } from './project-creation';

export interface GridProjectAddressResolution extends ProjectAddressResolution {
  inGrid: boolean;
}

const reference = z.string().regex(/^rec[a-zA-Z0-9]+$/, '请选择正式档案');
const baseRequest = {
  requestId: z.uuid(),
  revision: z.number().int().nonnegative(),
};
export const gridProjectCreateSchema = z.object({
  ...baseRequest,
  values: z.object({
    项目名称: z.string().trim().min(1, '请填写项目名称').max(200),
    详细地址: z.string().trim().min(1, '请填写详细地址').max(200),
    接单责任归属: z.enum(['我方网格负责', '服务商负责']),
    售后负责经销商: z.array(reference).max(1).optional(),
    项目指定接单负责人: z.array(reference).max(1).optional(),
    备注: z.string().trim().max(2000).optional(),
  }).strict(),
}).strict();
export const legacyGridSubsystemCreateSchema = z.object({
  ...baseRequest,
  projectRecordId: reference,
  name: z.string().trim().min(1, '请填写子系统名称').max(200),
  softwareType: z.string().trim().min(1, '请填写软件类型').max(100),
  solutionTags: z.array(z.string().trim().min(1)).min(1, '请选择解决方案标签').max(20),
  remark: z.string().trim().max(2000).default(''),
}).strict();
export const gridSubsystemCreateSchema = createSubsystemBaseSchema
  .safeExtend({ revision: baseRequest.revision })
  .transform(value => ({
    ...value,
    ...normalizeSubsystemCounts(value.softwareSystem, value),
    name: subsystemDisplayName(value.softwareSystem, value.softwareType),
  }));
export interface GridCreatedRecord {
  id: string;
  recordId: string;
  name: string;
  address?: string;
  parkcode?: string | null;
  softwareType?: string;
  number?: string;
  softwareSystem?: string;
  channelCount?: number | null;
  parkingSpaceCount?: number | null;
  legacy?: boolean;
}
export type GridSubsystemCreateResult = SubsystemCreateResult & GridCreatedRecord;
export interface GridCreateOptions {
  solutionOptions: string[];
  softwareTypeInput: 'text';
  projectFields: string[];
  providers: { id: string; name: string }[];
  staff: { id: string; name: string; providerIds: string[] }[];
}
