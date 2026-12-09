import { z } from 'zod';
export const associationGroupConfigSchema = z
  .object({
    target: z.literal('group'),
    chatId: z.string().regex(/^oc_[a-zA-Z0-9]+$/, '请填写有效的飞书群ID'),
    name: z.string().trim().min(1).max(100),
  })
  .strict();
export type AssociationGroupConfig = z.infer<typeof associationGroupConfigSchema>;
