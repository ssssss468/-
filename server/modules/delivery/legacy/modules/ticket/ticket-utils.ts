/** 工单模块通用工具（纯函数，无数据库依赖） */

export const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;

export const DEFAULT_RESPONSE_TIMEOUT_MINUTES = 30;

/** 业务月份键 YYYYMM（Asia/Shanghai） */
export const monthKey = (date: Date): string => {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${year}${month}`;
};

/** 业务当天 YYYY-MM-DD（Asia/Shanghai） */
export const todayIsoDate = (date: Date = new Date()): string => {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
};

/** 业务时区当月首日（UTC Date，可直接交给 Drizzle helper） */
export const monthStart = (date: Date = new Date()): Date => {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS);
  const startUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), 1);
  return new Date(startUtc - SHANGHAI_OFFSET_MS);
};

/** 在 YYYY-MM-DD 上增加月份 */
export const addMonthsToIsoDate = (isoDate: string, months: number): string => {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCMonth(base.getUTCMonth() + months);
  return base.toISOString().slice(0, 10);
};

export const toIsoString = (value: Date | null): string | null =>
  value ? value.toISOString() : null;

/** 沿异常 cause 链查找 PostgreSQL SQLSTATE */
export const findSqlState = (error: unknown): string | undefined => {
  let current: unknown = error;
  let depth = 0;
  while (current !== null && current !== undefined && depth < 6) {
    const candidate = current as { code?: unknown; cause?: unknown };
    if (
      typeof candidate.code === 'string' &&
      /^[0-9A-Z]{5}$/.test(candidate.code)
    ) {
      return candidate.code;
    }
    current = candidate.cause;
    depth += 1;
  }
  return undefined;
};

export const isUniqueViolation = (error: unknown): boolean =>
  findSqlState(error) === '23505';

export const collectIds = (
  values: (string | null | undefined)[],
): string[] => {
  const result: string[] = [];
  values.forEach((value: string | null | undefined) => {
    if (typeof value === 'string' && value.length > 0 && !result.includes(value)) {
      result.push(value);
    }
  });
  return result;
};
