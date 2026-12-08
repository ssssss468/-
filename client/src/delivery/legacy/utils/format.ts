import dayjs from 'dayjs';

const EMPTY_TEXT = '—';

/** 金额统一展示为千分位 + 两位小数（差额、合计都用它，避免同页出现多种格式）。 */
export const formatAmount = (value: number | null | undefined): string => {
  const amount = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return amount.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const formatDate = (value: string | null | undefined): string => {
  if (!value) return EMPTY_TEXT;
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : value;
};

export const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return EMPTY_TEXT;
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD HH:mm') : value;
};

/** 金额按分取整，避免浮点累加出现 0.000000001 这类假不平。 */
export const roundAmount = (value: number): number => Math.round(value * 100) / 100;
