/** 从后端异常结构提取可解释文案：优先 error.message，其次首条 fieldErrors，最后兜底 */
export const getErrorMessage = (
  error: unknown,
  fallback = '操作失败，请稍后重试',
): string => {
  if (!error || typeof error !== 'object') return fallback;
  const axiosError = error as {
    response?: { data?: { error?: { message?: string; fieldErrors?: Record<string, string[]> } } };
  };
  const err = axiosError.response?.data?.error;
  if (err?.message) return err.message;
  if (err?.fieldErrors) {
    const first = Object.values(err.fieldErrors)[0];
    if (Array.isArray(first) && first.length > 0) return first[0];
  }
  return fallback;
};
