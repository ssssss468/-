const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); }
catch { ({ JSDOM } = require(path.join(root, '.scratch/detail-home-qa/runtime/node_modules/jsdom'))); }
const swc = require('@swc/core');
require.extensions['.ts'] = (mod, filename) => mod._compile(swc.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, jsc: { parser: { syntax: 'typescript' }, target: 'es2022' }, module: { type: 'commonjs' },
}).code, filename);
const { buildDeliveryReadonlyDetails } = require('../shared/delivery-source/readonly-details.ts');
const html = fs.readFileSync(path.join(root, 'client/public/mobile-delivery-home.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
const dom = new JSDOM(html, { url: 'https://test.feishuapp.com/app/app_17jva2s4uvj/delivery/m/home', runScripts: 'outside-only' });
const w = dom.window;
w.AbortController = AbortController;
w.fetch = async () => ({ ok: false, status: 403, text: async () => JSON.stringify({ message: 'isolated test' }) });
w.eval(script);
const $ = id => w.document.getElementById(id);
const clone = x => JSON.parse(JSON.stringify(x));
const ticket = { id: 'same-id', ticketNo: 'SC-TEST-067', title: '完整详情', status: 'pending_acceptance', currentNode: 'acceptance', createdAt: '2026-12-16T02:10:00Z' };
const doc = {
  ticketId: ticket.id, projectId: 'project', projectName: '正式项目', projectManagerName: '项目负责人甲', contractNo: 'AKE-X202612-125',
  needConstruction: true, debugMode: 'onsite', source: { salesName: '销售姓名甲', acceptanceRequirement: 'offline_customer' },
  providerStaffNames: { constructionStaffName: '施工甲', debugStaffName: '调试乙', assistDebugStaffName: '协助丙' },
  values: { serviceLevel: 'SLA-A', plannedConstructionStart: '2026-12-16T04:00:00Z', plannedConstructionEnd: '2026-12-17T04:00:00Z',
    serviceAddress: '长地址'.repeat(80), operatorInfo: '运营方甲', parkingContact: '张三', parkingContactPhone: '前台转123/自由文本',
    constructionChecklistUrl: 'https://files.example/checklist', constructionProjectList: '历史交底名称', constructionProjectListUrl: '',
    debugProjectList: '调试资料', debugProjectListUrl: 'http://files.example/debug' },
  subsystems: [{ id: 'base:subsystem-A20', number: 'SYS-202612-000001', softwareSystem: '软件系统甲', systemSoftware: '软件类型甲', name: '正式子系统甲', parkcode: 'ParkCode-A20', sourceParkcode: 'LEGACY-UNVERIFIED' }, { id: 'base:subsystem-B20', number: 'SYS-202612-000002', name: '正式子系统乙', parkcode: 'ParkCode-B20' }],
  materialRows: [{ serviceMaterialCode: 'MAT-001', materialList: '完整物料甲\n第二行' }, { serviceMaterialCode: 'MAT-002', materialList: '物料乙'.repeat(100) }],
};
function projected(d = doc) { const copy = clone(d); copy.readonlyDetails = buildDeliveryReadonlyDetails(copy, { ...ticket, contractName: '合同全名' }); return copy; }
const rich = projected();
const passed = [];
function check(name, fn) { fn(); passed.push(name); }
function serve(d = rich, t = ticket) { w.requestSubmittedJson = async route => route.endsWith('/fields') ? clone(d) : clone(t); }
async function open(d = rich, t = ticket) { serve(d, t); await w.openTicketDetail(t); }
(async () => {
  await new Promise(resolve => setImmediate(resolve));
  w.submittedList.canManage = true;
  await open();
  check('真实静态页执行：共享构建器同ID投影字段同名同序同值', () => {
    const rows = [...$('dtBody').querySelectorAll('[data-detail-field]')];
    const fields = rich.readonlyDetails.sections.flatMap(s => s.fields);
    assert.deepEqual(rows.map(r => r.querySelector('.dt-k').textContent), fields.map(f => f.label));
    assert.deepEqual(rows.map(r => r.querySelector('.dt-v').textContent), fields.map(f => f.items?.length ? f.items.map(i => i.text).join('') : f.value || '—'));
    assert.equal($('dtBadge').textContent, fields.find(f => f.key === 'status').value);
    assert.equal(fields.find(f => f.key === 'projectName').items[0].route, '/delivery/projects/' + doc.projectId);
    assert.equal($('dtBody').querySelector('[data-detail-field="项目名称"] a').getAttribute('href'), '/app/app_17jva2s4uvj/delivery/projects/' + doc.projectId);
  });
  check('独立联系人电话、正式ParkCode、多物料完整、长文本与换行保留、无坐标', () => {
    assert.equal($('dtBody').querySelector('[data-detail-field="现场联系人"] .dt-v').textContent, '张三');
    assert.equal($('dtBody').querySelector('[data-detail-field="现场联系人联系方式"] .dt-v').textContent, '前台转123/自由文本');
    assert.ok($('dtBody').textContent.includes('ParkCode-A20') && $('dtBody').textContent.includes('ParkCode-B20'));
    assert.equal($('dtBody').querySelectorAll('.dt-material').length, 2);
    doc.materialRows.forEach(r => assert.ok($('dtBody').textContent.includes(r.materialList)));
    assert.ok($('dtBody').textContent.includes(doc.values.serviceAddress));
    assert.ok(!$('dtBody').textContent.includes('经纬度'));
  });
  check('HTTP(S)资料可点击，无URL历史名称纯文本', () => {
    assert.equal($('dtBody').querySelectorAll('[data-detail-section="documents"] a').length, 2);
    assert.equal($('dtBody').querySelector('[data-detail-field="施工交底资料"] a'), null);
    [...$('dtBody').querySelectorAll('a')].forEach(a => { assert.equal(a.target, '_blank'); assert.equal(a.rel, 'noopener noreferrer'); });
  });
  // Model supplied by the new contract; no frontend synthesis of project routes or ParkCodes.
  const routed = clone(rich);
  const projectField = routed.readonlyDetails.sections.flatMap(s => s.fields).find(f => f.key === 'projectName');
  projectField.items = [{ text: projectField.value, route: '/delivery/projects/proj-A20:123' }];
  const subsystemField = routed.readonlyDetails.sections.flatMap(s => s.fields).find(f => f.key === 'subsystems');
  assert.equal(subsystemField.items[0].text, 'SYS-202612-000001\n软件系统甲 · 软件类型甲\n历史记录名称：正式子系统甲\n正式ParkCode：ParkCode-A20\n来源ParkCode（待核实）：LEGACY-UNVERIFIED');
  await open(routed);
  check('受控项目route带真实document应用前缀跳转', () => {
    const a = $('dtBody').querySelector('[data-detail-field="项目名称"] a');
    assert.equal(a.getAttribute('href'), '/app/app_17jva2s4uvj/delivery/projects/proj-A20:123');
    assert.equal(a.href, 'https://test.feishuapp.com/app/app_17jva2s4uvj/delivery/projects/proj-A20:123');
    assert.equal(a.textContent, '正式项目');
  });
  check('正式ParkCode与待核实来源码按投影换行保留', () => {
    const item = $('dtBody').querySelector('[data-detail-field="关联子系统"] .dt-item');
    assert.equal(item.textContent, subsystemField.items[0].text);
    assert.equal(w.getComputedStyle(item.parentElement).whiteSpace, 'pre-wrap');
  });
  const baseEl = w.document.createElement('base'); baseEl.href = 'https://test.feishuapp.com/app/app_other123/delivery/m/home';
  w.document.head.prepend(baseEl); await open(routed);
  check('document baseURI不同应用前缀仍正确且不重复拼接', () => {
    assert.equal($('dtBody').querySelector('[data-detail-field="项目名称"] a').getAttribute('href'), '/app/app_other123/delivery/projects/proj-A20:123');
  });
  baseEl.href = 'about:srcdoc'; await open(routed);
  check('srcdoc无可解析应用前缀时采用现有canonical base', () => {
    assert.equal($('dtBody').querySelector('[data-detail-field="项目名称"] a').getAttribute('href'), '/app/app_17jva2s4uvj/delivery/projects/proj-A20:123');
  });
  baseEl.remove();
  const invalidRoutes = ['https://evil.example', 'javascript:alert(1)', '//evil.example', '/delivery/projects/',
    '/delivery/projects/../admin', '/delivery/projects/id?next=evil', '/delivery/projects/id#x', '/delivery/projects/id/extra',
    '/delivery/projects/%2e%2e', '/delivery/projects/id\\evil', '/delivery/projects/id\n', '/delivery/projects/中文'];
  const blocked = clone(routed);
  blocked.readonlyDetails.sections.flatMap(s => s.fields).find(f => f.key === 'projectName').items = invalidRoutes.map(route => ({ text: '<img onerror=alert(1)>', route }));
  await open(blocked);
  check('内部route严格白名单拒绝协议相对路径遍历查询片段编码换行', () => {
    const field = $('dtBody').querySelector('[data-detail-field="项目名称"]');
    assert.equal(field.querySelectorAll('a,img').length, 0);
    assert.equal(field.querySelectorAll('.dt-item').length, invalidRoutes.length);
  });
  const webFallback = clone(routed);
  webFallback.readonlyDetails.sections.flatMap(s => s.fields).find(f => f.key === 'projectName').items = [{ text: '合法资料', route: 'javascript:alert(1)', url: 'https://files.example/safe' }];
  await open(webFallback);
  check('非法route不放宽http(s)资料白名单', () => {
    assert.equal($('dtBody').querySelector('[data-detail-field="项目名称"] a').href, 'https://files.example/safe');
  });
  const evil = clone(rich), payload = '<img src=x onerror="window.hacked=1"> & <script>alert(1)</script>';
  evil.readonlyDetails.sections.find(s => s.key === 'summary').title = payload;
  evil.readonlyDetails.sections.find(s => s.key === 'summary').fields[0].label = payload;
  evil.readonlyDetails.sections.find(s => s.key === 'summary').fields[0].value = payload;
  const badUrls = ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'file:///C:/x', 'httpsx://evil', 'https://', 'java\nscript:alert(1)'];
  evil.readonlyDetails.sections.find(s => s.key === 'base').fields[0].items = badUrls.map(url => ({ text: payload, url })).concat([{ text: payload, url: 'https://safe.example/"<x>' }]);
  evil.readonlyDetails.materialRows[0] = { serviceMaterialCode: payload, materialList: payload };
  await open(evil);
  check('恶意标题标签正文物料纯文本，危险协议与相对链接不可点击', () => {
    assert.equal($('dtBody').querySelectorAll('img,script,iframe,[onerror]').length, 0);
    const links = $('dtBody').querySelectorAll('[data-detail-section="base"] [data-detail-field] a');
    assert.equal(links.length, 1, $('dtBody').outerHTML); assert.ok(links[0].href.startsWith('https://safe.example/'));
    assert.ok($('dtBody').textContent.includes(payload)); assert.equal(w.hacked, undefined);
  });
  w.closeTicketDetail();
  const updated = clone(rich); updated.readonlyDetails.sections.find(s => s.key === 'summary').fields.find(f => f.key === 'title').value = '刷新后的当前版本';
  await open(updated);
  check('关闭重开同ID读取新版本', () => assert.ok($('dtBody').textContent.includes('刷新后的当前版本')));
  let release;
  w.requestSubmittedJson = route => new Promise(resolve => { if (route.endsWith('/fields')) release = () => resolve(clone(rich)); else resolve(clone(ticket)); });
  const slow = w.openTicketDetail(ticket);
  check('慢请求加载立即清除旧正文', () => assert.equal($('dtBody').textContent, '正在读取最新工单详情…'));
  const other = { ...ticket, id: 'other-id', ticketNo: 'SC-OTHER' }, otherDoc = clone(updated); otherDoc.ticketId = other.id;
  otherDoc.readonlyDetails.sections.find(s => s.key === 'summary').fields.find(f => f.key === 'ticketNo').value = other.ticketNo;
  await open(otherDoc, other); release(); await slow;
  check('旧慢请求忽略abort仍不得串单', () => { assert.equal($('dtNo').textContent, 'SC-OTHER'); assert.ok($('dtBody').textContent.includes('刷新后的当前版本')); });
  w.requestSubmittedJson = route => new Promise(resolve => { if (route.endsWith('/fields')) release = () => resolve(clone(rich)); else resolve(clone(ticket)); });
  const closed = w.openTicketDetail(ticket); w.closeTicketDetail(); release(); await closed;
  check('关闭中的慢请求不能重新显示详情', () => assert.ok(!$('detailSheet').classList.contains('show')));
  for (const [name, mutate] of [
    ['缺失投影', d => delete d.readonlyDetails], ['不支持版本', d => d.readonlyDetails.version = 2],
    ['空分区', d => d.readonlyDetails.sections = []], ['字段类型异常', d => d.readonlyDetails.sections.find(s => s.key === 'summary').fields[0].value = {}],
    ['内部route类型异常', d => d.readonlyDetails.sections.find(s => s.key === 'summary').fields[0].items = [{ text: 'x', route: {} }]],
    ['附件类型异常', d => d.readonlyDetails.sections.find(s => s.key === 'summary').fields[0].items = [{ text: 'x', url: {} }]],
    ['物料缺失', d => delete d.readonlyDetails.materialRows], ['物料类型异常', d => d.readonlyDetails.materialRows[0].materialList = null],
    ['工单ID不符', d => d.ticketId = 'wrong'], ['重复字段', d => d.readonlyDetails.sections.find(s => s.key === 'summary').fields.push(d.readonlyDetails.sections.find(s => s.key === 'summary').fields[0])],
  ]) {
    await open(); const invalid = clone(rich); mutate(invalid); await open(invalid);
    check(name + '显示可重试错误且无旧内容', () => { assert.ok($('dtBody').querySelector('[role=alert]')); assert.ok($('dtBody').querySelector('button')); assert.equal($('dtBody').querySelector('section'), null); });
  }
  await open(); w.requestSubmittedJson = async () => { throw new Error('隔离网络失败'); }; await w.openTicketDetail(ticket);
  check('网络失败清除旧数据', () => assert.equal($('dtBody').querySelector('[role=alert]').textContent, '隔离网络失败'));
  serve(updated); $('dtBody').querySelector('button').click(); await new Promise(resolve => setImmediate(resolve));
  check('点击重试成功回读同ID最新值', () => assert.ok($('dtBody').textContent.includes('刷新后的当前版本')));
  const empty = projected({ ...doc, projectId: null, subsystems: [], materialRows: [] }); await open(empty);
  check('未关联和空物料空态', () => { assert.ok($('dtBody').textContent.includes('尚未关联项目')); assert.equal($('dtBody').querySelector('[data-detail-section="materials"] p').textContent, '—'); });
  w.submittedList.canManage = false; w.closeTicketDetail(); await w.openTicketDetail(ticket);
  check('保留管理详情原授权入口', () => assert.ok(!$('detailSheet').classList.contains('show')));
  fs.mkdirSync(path.join(root, '.scratch/detail-home-qa'), { recursive: true });
  fs.writeFileSync(path.join(root, '.scratch/detail-home-qa/results.json'), JSON.stringify({ date: '2026-12-16', count: passed.length, passed, boundary: 'jsdom executes actual static page and shared projection builder; isolated requests only, no production writes or notifications; no physical viewport/device validation' }, null, 2));
  console.log(JSON.stringify({ count: passed.length, passed }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => w.close());
