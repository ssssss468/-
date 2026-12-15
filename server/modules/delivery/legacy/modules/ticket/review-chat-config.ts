/**
 * 审核群配置（纯定义与判定，无 Nest/数据库依赖，便于脚本验证）。
 *
 * 口径（基线 §5「群成员校验」、工单 19/20）：
 * - 配置存于系统参数表，键名 REVIEW_CHAT_CONFIG_KEY，内容为 JSON：{ construction: "oc_…", debugging: "oc_…" }；
 * - 未配置、配置损坏、配置非法或读取失败时，一律回退到默认审核群，绝不因配置问题中断推送或审核权限校验；
 * - 默认群即此前硬编码的线上群，切换配置不改变未显式覆盖的群。
 */
import { z } from 'zod';

export const REVIEW_CHAT_CONFIG_KEY = 'delivery-review-chats';

export type ReviewChatKind = 'construction' | 'debugging';

const chatId = z.string().regex(/^oc_[0-9a-f]{16,}$/i, '群ID须为 oc_ 开头的有效飞书群ID');

export const reviewChatsSchema = z
  .object({
    construction: chatId,
    debugging: chatId,
  })
  .strict();

export type ReviewChats = z.infer<typeof reviewChatsSchema>;

/** 默认审核群（原硬编码的线上群）。 */
export const DEFAULT_REVIEW_CHATS: ReviewChats = {
  construction: 'oc_aa6a442be96f502a99377d5ce694404b',
  debugging: 'oc_4068d8931f91ab6466f68b934b56c1c8',
};

export type ReviewChatSource = 'default' | 'config' | 'fallback';

export interface ResolvedReviewChats extends ReviewChats {
  /** default=未配置；config=使用配置；fallback=配置不可用已回退默认。 */
  source: ReviewChatSource;
  /** 回退原因，仅 source=fallback 时存在。 */
  problem?: string;
}

/** 把系统参数表里的原始值解析为审核群；任何异常都回退默认，不抛错。 */
export function resolveReviewChats(stored: unknown): ResolvedReviewChats {
  if (stored === undefined || stored === null || stored === '') {
    return { ...DEFAULT_REVIEW_CHATS, source: 'default' };
  }
  let parsed: unknown = stored;
  if (typeof stored === 'string') {
    try {
      parsed = JSON.parse(stored);
    } catch {
      return { ...DEFAULT_REVIEW_CHATS, source: 'fallback', problem: '配置不是合法 JSON' };
    }
  }
  const result = reviewChatsSchema.safeParse(parsed);
  if (!result.success) {
    return {
      ...DEFAULT_REVIEW_CHATS,
      source: 'fallback',
      problem: result.error.issues.map((i) => `${i.path.join('.') || '配置'}：${i.message}`).join('；'),
    };
  }
  return { ...result.data, source: 'config' };
}

/** 校验管理员提交的配置；非法时抛出带可读文案的错误，合法时返回规范化后的配置。 */
export function parseReviewChatsInput(input: unknown): ReviewChats {
  const result = reviewChatsSchema.safeParse(input);
  if (result.success) return result.data;
  throw new Error(result.error.issues.map((i) => `${i.path.join('.') || '配置'}：${i.message}`).join('；'));
}
