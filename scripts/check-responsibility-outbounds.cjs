const assert = require('node:assert/strict');
const test = require('node:test');
require('./register-server-ts.cjs');
const { contractDetailUrl, loadContractOutbounds, plmpOutboundUrl } =
  require('../client/src/pages/service-center/contract-outbounds.ts');

test('按精确合同号查询，去重，排除退货和空单号', async t => {
  const rows = [
    { contractNo: 'A-1', outboundOrderNo: ' XSCKD0001 ' },
    { contractNo: 'A-1', outboundOrderNo: 'XSCKD0001' },
    { contractNo: 'A-1', outboundOrderNo: 'XSCKD0002' },
    { contractNo: 'A-10', outboundOrderNo: 'OTHER' },
    { contractNo: 'A-1', outboundOrderNo: 'XSTHD0123' },
    { contractNo: 'A-1', outboundOrderNo: 'ADJUST', taxIncludedAmount: -1 },
    { contractNo: 'A-1', outboundOrderNo: '' },
  ];
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.match(url, /\/app\/app_17fsgyg2pwy\/api\/contracts\/sales-outbound\/A-1$/);
    assert.equal(options.credentials, 'include');
    assert.equal(options.redirect, 'manual');
    assert.equal(options.signal, signal);
    return Response.json({ code: 0, data: rows });
  });
  assert.deepEqual(await loadContractOutbounds('A-1', signal), ['XSCKD0001', 'XSCKD0002']);
});

test('未登录、无权限、异常响应与空结果独立处理', async t => {
  const mocked = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  await assert.rejects(loadContractOutbounds('A-1'), /先登录/);
  mocked.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(loadContractOutbounds('A-1'), /没有该合同/);
  mocked.mock.mockImplementation(async () => new Response('<html/>', { status: 200 }));
  await assert.rejects(loadContractOutbounds('A-1'), /暂时无法/);
  mocked.mock.mockImplementation(async () => Response.json([]));
  assert.deepEqual(await loadContractOutbounds('A-1'), []);
});

test('PLMP 地址使用完整出库单号并编码查询参数', () => {
  assert.equal(plmpOutboundUrl(' QTCK005735 '),
    'https://plmp.yidianting.xin/product-lifecycle/background/product/index.html#/external/stock-out?deliveryOrderNo=QTCK005735');
  assert.match(plmpOutboundUrl('OUT&1=2'), /deliveryOrderNo=OUT%261%3D2$/);
  assert.match(contractDetailUrl('A&1'), /contractNo=A%261$/);
});
