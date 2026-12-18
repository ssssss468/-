require('../scripts/register-server-ts.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const lark = require('../server/common/lark-openapi.ts');
const { BaseRepository } = require('../server/modules/service-center/base.repository.ts');

test('creating a contact and its project relation uses distinct, retry-stable Base tokens', async (t) => {
  const requests = [];
  const written = new Map();
  t.mock.method(lark, 'callLarkJson', async (_options, request) => request({
    request: async ({ url, params, method }) => {
      const token = params?.client_token;
      requests.push({ token, method });
      const previous = written.get(token);
      if (token && previous) {
        assert.equal(previous.url, url, 'Base rejects the same token for a different write');
        return previous.result;
      }
      const result = { data: { record: { record_id: `recTest${requests.length}` } } };
      if (token) written.set(token, { url, result });
      return result;
    },
  }));
  const base = new BaseRepository();
  t.mock.method(base.reads, 'invalidateArchives', async () => {});
  t.mock.method(base, 'configured', () => true);
  t.mock.method(base, 'writesEnabled', () => true);
  t.mock.method(base, 'demoWritesOnly', () => false);
  const requestId = randomUUID();
  const contact = await base.write('contacts', { 姓名: '演示联系人' }, undefined, requestId);
  const relation = await base.write('contactRelations', { 联系人: [contact.record_id] }, undefined, requestId);
  const retry = await base.write('contactRelations', { 联系人: [contact.record_id] }, undefined, requestId);
  await base.write('contactRelations', {}, relation.record_id, requestId);

  assert.equal(requests[0].token, requestId);
  assert.notEqual(requests[0].token, requests[1].token);
  assert.match(requests[1].token, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
  assert.equal(retry.record_id, relation.record_id);
  assert.equal(requests[3].token, undefined);
});
