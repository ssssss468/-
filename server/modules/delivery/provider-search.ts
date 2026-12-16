export const SEARCH_PAGE_SIZE = 30;

export function normalizeKeyword(keyword: string, maxLength = 100) {
  const value = String(keyword ?? '').trim();
  if (value.length > maxLength) throw new RangeError('搜索参数不正确');
  return value;
}

export function normalizePage(page: unknown) {
  const value = Number(page);
  if (!Number.isInteger(value) || value < 1) throw new RangeError('搜索参数不正确');
  return value;
}

export function escapeLikePattern(keyword: string) {
  return keyword.replace(/[\\%_]/g, '\\$&');
}

export function fuzzyNameFilter<T>(
  items: T[],
  keyword: string,
  getName: (item: T) => string,
) {
  const value = normalizeKeyword(keyword).toLocaleLowerCase('zh-Hans-CN');
  if (!value) return items;
  return items.filter((item) => getName(item)
    .toLocaleLowerCase('zh-Hans-CN')
    .includes(value));
}

export function boundedFuzzySearch<T>(
  items: T[],
  keyword: string,
  getName: (item: T) => string,
  page = 1,
  pageSize = SEARCH_PAGE_SIZE,
) {
  const matches = fuzzyNameFilter(items, keyword, getName);
  const start = (page - 1) * pageSize;
  return {
    items: matches.slice(start, start + pageSize),
    hasMore: matches.length > start + pageSize,
  };
}
