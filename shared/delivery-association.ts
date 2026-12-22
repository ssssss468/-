import { z } from 'zod';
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
  reason: z.string().trim().min(1, '请填写变更原因').max(500, '变更原因最多500字').optional(),
}).strict();
export type ProjectChangeInput = z.infer<typeof projectChangeSchema>;
