/**
 * 审核通知失败策略（施工/调试审核通知共用，无外部依赖，便于脚本验证）。
 *
 * 口径：
 * - 服务商未绑定飞书身份属于「不会自愈」的失败：重试多少次结果都一样，立即终止并留明确原因，等待人工处理；
 * - 其余失败（网络、飞书限流等）按指数退避有限重试，达到上限后终止；
 * - 终止的通知不再回到待发送队列；服务商绑定身份后，该工单下一次提交/打回会生成新的通知任务。
 */
export const REVIEW_NOTICE_MAX_ATTEMPTS = 7;

/** 接收人未绑定飞书身份（或平台未能匹配到飞书账号）。 */
export class ReviewNoticeUnboundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReviewNoticeUnboundError';
  }
}

export const isUnboundIdentityError = (e: unknown): boolean => e instanceof ReviewNoticeUnboundError;

export type ReviewNoticeTerminal = 'unbound_identity' | 'max_attempts' | null;

export interface ReviewNoticeFailureDecision {
  state: 'pending' | 'failed';
  attempts: number;
  /** 下次可发送时间戳；终止时为 0。 */
  next: number;
  error: string;
  terminal: ReviewNoticeTerminal;
}

/** 计算一次失败之后通知任务的去向。 */
export function decideReviewNoticeFailure(
  job: { attempts: number },
  error: unknown,
  now: number = Date.now(),
): ReviewNoticeFailureDecision {
  const message = error instanceof Error ? error.message : '通知失败';
  const attempts = job.attempts + 1;
  if (isUnboundIdentityError(error)) {
    return { state: 'failed', attempts, next: 0, error: message, terminal: 'unbound_identity' };
  }
  if (attempts >= REVIEW_NOTICE_MAX_ATTEMPTS) {
    return { state: 'failed', attempts, next: 0, error: message, terminal: 'max_attempts' };
  }
  return {
    state: 'pending',
    attempts,
    next: now + Math.min(3600000, 30000 * 2 ** Math.min(attempts, 7)),
    error: message,
    terminal: null,
  };
}

/** 写入工单日志的文案；label 为「施工」或「调试」。 */
export function reviewNoticeLog(
  job: { state: string; attempts: number; ticketNo?: string; error?: string; terminal?: ReviewNoticeTerminal },
  label: string,
): string {
  if (job.state === 'sent') return `${label}审核通知已发送`;
  if (job.state === 'failed') {
    if (job.terminal === 'unbound_identity') {
      return `${label}审核通知已终止，不再重试：${job.error ?? '接收人未绑定飞书身份'}。请为服务商绑定飞书身份后人工补发（工单 ${job.ticketNo ?? '-'}）`;
    }
    return `${label}审核通知已终止：重试 ${job.attempts} 次仍失败——${job.error ?? '通知失败'}`;
  }
  return `${label}审核通知失败，保留重试：${job.error ?? '通知失败'}`;
}

/** 未绑定身份终止后向审核群推送的运维提醒卡；文案只含工单号与标题，不暴露平台内部标识（工单 17）。 */
export function reviewOpsAlertCard(
  job: { ticketNo?: string; title?: string; error?: string },
  label: string,
): {
  header: { template: string; title: { tag: string; content: string } };
  elements: { tag: string; text: { tag: string; content: string } }[];
} {
  return {
    header: { template: 'red', title: { tag: 'plain_text', content: label + '审核通知无法送达，请处理' } },
    elements: [
      {
        tag: 'div',
        text: {
          tag: 'plain_text',
          content:
            '工单号：' + (job.ticketNo ?? '-') + '\n' +
            (job.title ?? '') + '\n' +
            '原因：' + (job.error ?? '接收人未绑定飞书身份') + '\n' +
            '请为该服务商绑定飞书身份后人工补发审核通知。',
        },
      },
    ],
  };
}

/** 运维提醒发送结果的工单日志文案。 */
export function reviewAlertLog(job: { alert?: string }, label: string): string {
  return job.alert === 'sent'
    ? label + '审核通知已终止：运维提醒已推送到审核群'
    : label + '审核通知已终止：运维提醒推送失败，稍后自动重试';
}
