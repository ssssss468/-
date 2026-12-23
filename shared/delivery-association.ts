import { z } from 'zod';
import { channelCountSchema, parkingSpaceCountSchema } from './subsystem-management';
export const associationGroupConfigSchema = z
  .object({
    target: z.literal('group'),
    chatId: z.string().regex(/^oc_[a-zA-Z0-9]+$/, '请填写有效的飞书群ID'),
    name: z.string().trim().min(1).max(100),
  })
  .strict();
export type AssociationGroupConfig = z.infer<typeof associationGroupConfigSchema>;
export const projectChangeSchema = z.object({
  projectRecordId: z.string().regex(/^rec[a-zA-Z0-9]+$/, '请选择项目档案中的项目'),
  revision: z.number().int().nonnegative(),
  operatorInfo: z.string().trim().min(1, '请填写运营/使用方').max(2000, '运营/使用方最多2000字').optional(),
  reason: z.string().trim().min(1, '请填写变更原因').max(500, '变更原因最多500字').optional(),
  subsystemIds: z.array(z.string().regex(/^base:rec[a-zA-Z0-9]+$/, '请选择正式子系统'))
    .max(1, '变更项目只能选择一个子系统').optional(),
  counts: z.array(z.object({
    subsystemId: z.string().regex(/^base:rec[a-zA-Z0-9]+$/, '请选择正式子系统'),
    channelCount: channelCountSchema.optional().default(null),
    parkingSpaceCount: parkingSpaceCountSchema.optional().default(null),
  }).strict()).max(1, '变更项目只能选择一个子系统').optional(),
}).strict().superRefine((value, context) => {
  if (!value.counts) return;
  if (value.counts.length !== (value.subsystemIds?.length ?? 0) ||
      value.counts.some(item => !value.subsystemIds?.includes(item.subsystemId)))
    context.addIssue({ code: 'custom', path: ['counts'], message: '请核对所选子系统的车位数和通道数' });
});
export type ProjectChangeInput = z.infer<typeof projectChangeSchema>;
