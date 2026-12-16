require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { ErpContractService } = require('../dist/server/modules/delivery/erp-contract.service');

test('真实下拉分页限制每页大小，首/中/末页无重复且hasMore正确', async () => {
  const records = Array.from({ length: 65 }, (_, index) => [index + 1, 'AKE-' + (index + 1), '', 'C', '', '']);
  const requests = [];
  const service = new ErpContractService({});
  service.k3Call = async (_api, body) => {
    const request = JSON.parse(body.data);
    requests.push(request);
    return records.slice(0, request.TopRowCount).slice(request.StartRow, request.StartRow + request.Limit);
  };
  const pages = await Promise.all([1, 2, 3].map(page => service.search('', page, 30)));
  assert.deepEqual(pages.map(page => page.items.length), [30, 30, 5]);
  assert.deepEqual(pages.map(page => page.hasMore), [true, true, false]);
  assert.deepEqual(pages.flatMap(page => page.items.map(item => item.recordId)), records.map(row => String(row[0])));
  assert.deepEqual(requests.map(request => [request.StartRow, request.Limit, request.TopRowCount]), [[0, 31, 31], [30, 31, 61], [60, 31, 91]]);
  assert(requests.every(request => request.FilterString.includes("FDocumentStatus='C'")));
});

test('空末页无更多；ERP错误对象不伪装成空合同或空白成功行', async () => {
  const service = new ErpContractService({});
  service.k3Call = async () => [];
  assert.deepEqual((await service.search('', 1, 30)).items, []);
  assert.equal((await service.search('', 1, 30)).hasMore, false);
  for (const payload of [{ Result: { ResponseStatus: { IsSuccess: false } } }, [{ Result: 'error' }]]) {
    service.k3Call = async () => payload;
    await assert.rejects(service.search('', 1, 30), /合同查询失败/);
  }
});
