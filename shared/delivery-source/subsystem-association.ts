import { channelCountSchema, parkingSpaceCountSchema } from '../subsystem-management';
import { z } from 'zod';
import type { DeliverySubsystem } from './delivery-fields';
import { DEBUG_PHOTO_RULES } from './debug-photo-rules';
import { softwareSystemPhotoCategories } from './software-system';

export const subsystemReference = z.union([z.uuid(), z.string().regex(/^base:rec[a-zA-Z0-9]+$/)]);
export const saveSubsystemAssociationSchema = z.object({
  counts: z.array(z.object({
    subsystemId: subsystemReference,
    channelCount: channelCountSchema.optional().default(null),
    parkingSpaceCount: parkingSpaceCountSchema.optional().default(null),
  }).strict()).max(100).optional(),
  revision: z.number().int().nonnegative(),
  subsystemIds: z.array(subsystemReference).min(1, '至少关联一个子系统').max(100),
}).strict().superRefine((v, ctx) => {
  if (v.counts && (new Set(v.counts.map(c => c.subsystemId)).size !== v.counts.length || v.counts.length !== v.subsystemIds.length || v.counts.some(c => !v.subsystemIds.includes(c.subsystemId))))
    ctx.addIssue({ code: 'custom', path: ['counts'], message: '请核对每个子系统的车位数和通道数' });
  if (new Set(v.subsystemIds).size !== v.subsystemIds.length)
    ctx.addIssue({ code: 'custom', path: ['subsystemIds'], message: '不能重复关联同一子系统' });
});
export interface SubsystemAssociationDocument {
  ticketId: string;
  revision: number;
  projectRecordId?: string;
  canEdit: boolean;
  lockedReason: string;
  selected: DeliverySubsystem[];
  items: DeliverySubsystem[];
  hasMore: boolean;
  nextCursor?: string;
}
const categoryByTag: Record<string, string> = { '出入口': '0', '车位引导': '1', '人行门禁': '3' };
export function formalPhotoCategories(tags: string[]): { photoCategories: string[]; missingFields: string[] } {
  const unknown = tags.filter(tag => !categoryByTag[tag]);
  return {
    photoCategories: [...new Set(tags.flatMap(tag => categoryByTag[tag] ? [categoryByTag[tag]] : []))],
    missingFields: !tags.length ? ['解决方案标签（执行分类）'] : unknown.map(tag => '执行分类未映射：' + tag),
  };
}
/** Both UI and server must consume this union rather than choosing the first category. */
export function subsystemPhotoRules(subsystem: Pick<DeliverySubsystem, 'source' | 'productType' | 'photoCategories' | 'missingFields'> & Partial<Pick<DeliverySubsystem, 'softwareSystem' | 'systemSoftware'>>) {
  const legacyCategory = subsystem.productType.includes('引导') ? '1' : subsystem.productType.includes('路边') ? '2' : subsystem.productType.includes('门禁') ? '3' : '0';
  const formalClassification = subsystem.source === 'base' && subsystem.softwareSystem !== undefined
    ? softwareSystemPhotoCategories(subsystem.softwareSystem, subsystem.systemSoftware ?? '') : undefined;
  const categories = formalClassification ? formalClassification.photoCategories : subsystem.source === 'base' ? subsystem.photoCategories ?? [] : [legacyCategory];
  const errors = [...(subsystem.missingFields ?? [])];
  if (formalClassification) errors.push(...formalClassification.missingFields);
  if (!categories.length) errors.push('缺少明确的影像执行分类');
  const merged = new Map<string, (typeof DEBUG_PHOTO_RULES)[string][number]>();
  for (const category of categories) {
    if (!DEBUG_PHOTO_RULES[category]) { errors.push('未知影像执行分类：' + category); continue; }
    for (const rule of DEBUG_PHOTO_RULES[category]) {
      const previous = merged.get(rule.key);
      merged.set(rule.key, previous ? {
        ...previous, min: Math.max(previous.min, rule.min), max: Math.min(previous.max, rule.max),
        required: previous.required || rule.required,
      } : { ...rule });
    }
  }
  for (const rule of merged.values())
    if (rule.min > rule.max) errors.push('影像数量规则冲突：' + rule.key);
  return { rules: [...merged.values()], errors: [...new Set(errors)] };
}
