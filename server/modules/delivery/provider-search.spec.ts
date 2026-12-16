import assert from 'node:assert/strict';
import test from 'node:test';

const {
  boundedFuzzySearch,
  escapeLikePattern,
  normalizeKeyword,
  normalizePage,
} = await import('./provider-search.ts');

test('keyword and page normalization trims input and rejects invalid values', () => {
  assert.equal(normalizeKeyword(' ABC '), 'ABC');
  assert.equal(normalizePage('2'), 2);
  assert.throws(() => normalizeKeyword('a'.repeat(101)), /搜索参数不正确/);
  assert.throws(() => normalizePage('0'), /搜索参数不正确/);
  assert.throws(() => normalizePage('1.5'), /搜索参数不正确/);
});

test('LIKE patterns escape backslash, percent, and underscore', () => {
  assert.equal(escapeLikePattern('a\\b%c_d'), 'a\\\\b\\%c\\_d');
});

test('fuzzy search is case-insensitive, partial, bounded, and ordered', () => {
  const items = [
    { id: '1', name: 'Ake Services' },
    { id: '2', name: 'akeparking服务商' },
    { id: '3', name: '北京AKE运维' },
    { id: '4', name: '其他服务商' },
    { id: '5', name: 'AKE 2' },
  ];
  assert.deepEqual(
    boundedFuzzySearch(items, '  ake ', item => item.name).items.map(item => item.id),
    ['1', '2', '3', '5'],
  );
  const many = Array.from({ length: 31 }, (_, index) => ({ id: String(index), name: 'AKE-' + index }));
  const page = boundedFuzzySearch(many, 'ake', item => item.name);
  assert.equal(page.items.length, 30);
  assert.equal(page.hasMore, true);
  assert.deepEqual(boundedFuzzySearch(items, '', item => item.name), { items, hasMore: false });
});
