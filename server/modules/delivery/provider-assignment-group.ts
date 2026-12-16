import { eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { sysParam } from './legacy/database/schema';

export const PROVIDER_ASSIGNMENT_CONFIG = 'delivery-provider-group';
export const DEFAULT_PROVIDER_ASSIGNMENT_GROUP = {
  target: 'group' as const,
  chatId: 'oc_85611d96e77ec3739739fa503cdfa6ae',
  name: '艾服务｜施工调试服务商确认',
};

export async function providerAssignmentGroup(db: PostgresJsDatabase) {
  const [row] = await db.select().from(sysParam).where(eq(sysParam.paramKey, PROVIDER_ASSIGNMENT_CONFIG));
  const config = row ? JSON.parse(row.paramValue) as { target?: string; chatId?: string } : DEFAULT_PROVIDER_ASSIGNMENT_GROUP;
  const chatId = config?.chatId ?? '';
  if (config?.target !== 'group' || !/^oc_[a-z0-9]+$/i.test(chatId)) {
    throw new Error('施工组飞书群未配置');
  }
  return chatId;
}
