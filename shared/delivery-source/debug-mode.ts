import { z } from 'zod';

/** remote is accepted only for historical contracts and older clients. */
export const DEBUG_MODES = ['onsite', 'none'] as const;
export type DebugMode = (typeof DEBUG_MODES)[number];
export const DEBUG_MODE_LABELS: Record<DebugMode, string> = {
  onsite: '需调试',
  none: '无需调试',
};

export function normalizeDebugMode(value: unknown): DebugMode | null {
  if (value === 'onsite' || value === 'remote') return 'onsite';
  if (value === 'none') return 'none';
  return null;
}

export function debugModeLabel(value: unknown): string {
  const mode = normalizeDebugMode(value);
  return mode ? DEBUG_MODE_LABELS[mode] : '';
}

export const canonicalDebugModeSchema = z.enum(['onsite', 'remote', 'none'])
  .transform(value => value === 'remote' ? 'onsite' as const : value);

/** Base descriptions are explicit values, never a truthy "anything means required". */
export function baseContractDebugMode(value: string): DebugMode | null {
  const text = value.trim();
  if (text === '无需调试') return 'none';
  if (['需调试', '线上调试', '线下调试', '远程调试', '上门调试'].includes(text)) return 'onsite';
  return normalizeDebugMode(text);
}
