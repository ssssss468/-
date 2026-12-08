import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { PermissionError } from './api';

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return '未设置';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

export const parsePhotoUrls = (text: string | undefined): string[] =>
  (text ?? '')
    .split(/[\n,，;；\s]+/u)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

export const readErrorMessage = (error: unknown): string =>
  error instanceof PermissionError
    ? error.message
    : getErrorMessage(error);

export const optionalText = (
  value: string | undefined,
): string | undefined => {
  const text = value?.trim();
  return text ? text : undefined;
};

export const optionalNumber = (
  value: string | undefined,
): number | undefined => {
  const text = value?.trim();
  if (!text) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
};
