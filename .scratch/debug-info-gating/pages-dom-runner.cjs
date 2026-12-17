const { JSDOM } = require('./jsdom-runner/node_modules/jsdom');

const port = 5257;
let checks = 0;
const assert = (value, message) => {
  if (!value) throw new Error(message);
  checks++;
};
const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const text = dom => dom.window.document.body.textContent.replace(/\s+/g, ' ');
const associationFor = mock => {
  const debug = mock.scene !== 'association-no-debug-missing';
  const missing = mock.scene === 'association-debug-subsystem'
    ? ['关联子系统']
    : debug
      ? ['关联项目', '关联子系统', '运营方/管理方']
      : ['关联项目'];
  return {
    job: { state: mock.jobState, name: '隔离项目经理', card: 'sent', projectRecordId: mock.associated ? 'recProject' : undefined },
    ticketNo: 'SC-ISOLATED-001', contractNo: 'QA-CONTRACT', contractName: '隔离合同',
    revision: mock.revision, canComplete: mock.jobState === 'pending', canRetry: true,
    gridAssociation: true, gridPreparation: true, gridStaffId: 'recGrid', serviceAddress: '隔离服务地址',
    projectRecordId: mock.associated ? 'recProject' : null, projectName: mock.associated ? '隔离项目' : null,
    canAssociateSubsystems: mock.associated, subsystemLockedReason: mock.associated ? '' : '先关联项目',
    canCreateProject: mock.jobState === 'pending', canCreateSubsystem: mock.associated,
    missingFields: missing, operatorRequired: debug, operatorInfo: mock.operator,
    canEditOperator: false, externalDebugProviderMode: false,
  };
};
const subsystemFor = mock => ({
  ticketId: 'fixture', revision: mock.revision,
  canEdit: mock.associated && mock.scene !== 'detail-readonly',
  lockedReason: mock.scene === 'detail-readonly' ? '当前仅可查看子系统关联。' : '',
  selected: mock.associated ? [{ id: 'base:recSubsystemA', number: 'SYS-202612-000001', name: '', source: 'base', softwareSystem: '出入口系统', systemSoftware: '出入口软件', parkcode: 'PARK-001', sourceParkcode: '', missingFields: [] }] : [],
  items: mock.associated && mock.scene !== 'detail-readonly' ? [{ id: 'base:recSubsystemA', number: 'SYS-202612-000001', name: '', source: 'base', softwareSystem: '出入口系统', systemSoftware: '出入口软件', parkcode: 'PARK-001', sourceParkcode: '', missingFields: [] }] : [],
  hasMore: false,
});
const fieldFor = () => ({
  ticketId: 'fixture', revision: 8, contractId: null, contractNo: null, projectId: null,
  projectName: null, projectAddress: null, projectManagerName: null, erpOrderNo: null,
  needConstruction: false, debugMode: 'onsite', surveyTicketNo: null, materialRows: [], surveyAttachments: [],
  source: {
    salesUserId: '', salesName: '', serviceLevel: '', surveyTicketNo: '', acceptanceRequirement: 'none',
    materialList: '', materialOrderNo: '', materialRows: [], surveyAttachmentNo: '', surveyAttachments: [],
  },
  values: {
    serviceLevel: '', orderNo: '', projectManagerStaffId: '', province: '', city: '', district: '', town: '',
    serviceAddress: '隔离服务地址', longitude: 113, latitude: 23, operatorInfo: '', operatorPhone: '',
    parkingContact: '', parkingContactPhone: '', plannedConstructionStart: '', plannedConstructionEnd: '',
    constructionStaffId: '', debugStaffId: '', constructionProjectList: '', constructionProjectListUrl: '',
    debugProjectList: '', debugProjectListUrl: '', assistDebugStaffId: '', constructionChecklistUrl: '',
    serviceMaterialCode: '', subsystemIds: [], subsystemCounts: [], acceptanceFiles: [],
  },
  providerStaffNames: { constructionStaffName: null, debugStaffName: null, assistDebugStaffName: null },
  constructionTransferState: { canTransfer: false, reason: '' }, subsystems: [], missingFields: [],
});
const associationTicketFor = () => ({
  ticketNo: 'SC-ISOLATED-001', title: '页面对齐隔离工单',
  readonlyDetails: { sections: [], materialRows: [] },
  statusLabel: '待关联项目', currentNode: '', contractNo: 'QA-CONTRACT',
  contractName: '隔离合同', salesName: '隔离销售', serviceLevel: '标准',
  constructionText: '无需施工', debugText: '现场调试', acceptanceText: '线上验收',
  orderNo: '', serviceAddress: '隔离服务地址', parkingContact: '', parkingContactPhone: '',
  operatorInfo: '', plannedConstructionStart: '', plannedConstructionEnd: '', projectManager: '隔离项目经理',
});
const projectsFor = mock => {
  const project = mock.associated ? [] : [{ id: 'recProject', name: '隔离项目', address: '隔离服务地址' }];
  return { items: project, next: null, suggestions: project, uniqueMatch: project[0] ?? null };
};
const context = async (scene, path = '/delivery/associate/fixture') => {
  const html = '<!doctype html><html lang="zh-CN"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div></body></html>';
  const dom = new JSDOM(html, { url: `http://127.0.0.1:${port}${path}`, pretendToBeVisual: true, runScripts: 'outside-only' });
  dom.window.fetch = fetch;
  dom.window.__pagesScene = scene;
  dom.window.__pagesQa = { requests: [], responses: [], error: '' };
  dom.window.__mock = {
    scene,
    revision: 8,
    jobState: scene.startsWith('detail') || scene === 'association-debug-subsystem' ? 'complete' : 'pending',
    associated: !['association-debug-missing', 'association-no-debug-missing'].includes(scene),
    operator: scene === 'association-debug-subsystem' ? '隔离运营方' : '',
  };
  dom.window.__ticket = () => ({
    id: 'fixture', ticketType: 'delivery', title: '页面对齐隔离工单', ticketNo: 'SC-ISOLATED-001',
    status: 'pending_project', currentNode: 'debugging', dispatchMode: 'onsite', createdAt: '2026-12-17T00:00:00.000Z',
  });
  dom.window.__api = requestPath => requestPath.endsWith('/fields')
    ? fieldFor()
    : requestPath.endsWith('/subsystem-association')
      ? subsystemFor(dom.window.__mock)
      : requestPath.endsWith('/ticket')
        ? associationTicketFor()
        : requestPath.endsWith('/projects')
          ? projectsFor(dom.window.__mock)
          : associationFor(dom.window.__mock);
  dom.window.__apiCall = (method, requestPath, body) => {
    dom.window.__pagesQa.requests.push({ method, path: requestPath });
    const respond = data => {
      dom.window.__pagesQa.responses.push({ method, path: requestPath, data });
      return Promise.resolve({ data });
    };
    if (method === 'POST' && requestPath.endsWith('/complete')) {
      if (!body?.operatorInfo?.trim()) return Promise.reject(new Error('请填写运营方/管理方'));
      Object.assign(dom.window.__mock, {
        jobState: 'complete', associated: true, operator: body.operatorInfo.trim(),
        revision: dom.window.__mock.revision + 1, scene: 'association-debug-subsystem',
      });
      dom.window.cache.invalidateQueries();
      return respond({ success: true });
    }
    if (method !== 'GET') return Promise.reject(new Error('fixture blocked unexpected write'));
    return respond(dom.window.__api(requestPath));
  };
  dom.window.scrollTo = () => {};
  dom.window.matchMedia ||= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  dom.window.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
  dom.window.addEventListener('error', event => { dom.window.__pagesQa.error = String(event.error ?? event.message); });
  const app = await (await fetch(`http://127.0.0.1:${port}/app.js`)).text();
  dom.window.eval(app);
  return dom;
};
const ready = async (dom, predicate, message, timeout = 5000) => {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (dom.window.__pagesQa?.error) throw new Error(`${message}\nrender error: ${dom.window.__pagesQa.error}`);
    try { if (predicate(dom.window.document)) return; } catch {}
    await sleep(50);
  }
  const queryStates = dom.window.cache?.getQueryCache().getAll().map(query => ({
    key: query.queryKey.join('|'), status: query.state.status, error: query.state.error?.message,
  }));
  throw new Error(`${message}\n${text(dom).slice(0, 700)}\nresponses=${JSON.stringify(dom.window.__pagesQa.responses)}\nqueries=${JSON.stringify(queryStates)}`);
};
const setInput = (dom, selector, value) => {
  const input = dom.window.document.querySelector(selector);
  assert(!!input, `Missing input ${selector}`);
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
};
const clickButton = (dom, label) => {
  const button = [...dom.window.document.querySelectorAll('button')].find(item => item.textContent.trim() === label);
  assert(!!button, `Missing button: ${label}\n${text(dom).slice(0, 700)}`);
  button.click();
};

(async () => {
  let dom = await context('detail-readonly', '/delivery/tickets/fixture');
  await ready(dom, document => !!document.querySelector('[aria-label="子系统关联"]') && text(dom).includes('已保存关联（1）'), 'Read-only association panel did not render');
  const associationSection = dom.window.document.querySelector('[aria-label="子系统关联"]');
  assert(!associationSection.querySelector('input[type="checkbox"]'), 'Read-only association panel exposed a subsystem checkbox');
  assert(!associationSection.querySelector('input'), 'Read-only association panel exposed a search input');
  assert(![...associationSection.querySelectorAll('button')].some(button => button.textContent.trim() === '保存关联'), 'Read-only association panel exposed save');
  assert(text(dom).includes('正式 parkcode：PARK-001'), 'Read-only association value missing');
  assert(text(dom).includes('需调试工单待关联项目、运营方/管理方及调试前关联正式子系统。'), 'Pending debug association guide missing');
  assert(!!dom.window.document.querySelector('a[href="/delivery/associate/fixture"]'), 'Detail association route missing');
  dom.window.close();

  dom = await context('association-debug-missing');
  await ready(dom, document => document.querySelectorAll('[data-testid="association-missing-fields"] li').length === 3, 'Three-field debug guide did not render');
  const missing = [...dom.window.document.querySelectorAll('[data-testid="association-missing-fields"] li')].map(item => item.textContent.trim().replace(/^•\s*/, ''));
  assert(JSON.stringify(missing) === JSON.stringify(['关联项目', '关联子系统', '运营方/管理方']), `Missing guide order/content wrong: ${missing.join('、')}`);
  assert(text(dom).includes('待补齐：关联项目、关联子系统、运营方/管理方'), 'Missing-fields badge missing');
  assert(text(dom).includes('关联项目和调试准备'), 'Debug association title missing');
  assert(text(dom).includes('三项齐备后调试执行才会推送'), 'Execution gating guidance missing');
  await ready(dom, document => !!document.querySelector('#association-operator-info'), 'Required operator input missing');
  assert(!!dom.window.document.querySelector('#association-operator-info'), 'Operator input must be visible for required debug');
  await ready(dom, document => !!document.querySelector('#association-operator-info'), 'Operator input state missing');
  setInput(dom, '#association-operator-info', '隔离运营方');
  await ready(dom, document => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === '确认关联并回填工单' && !button.disabled), 'Association submit remained disabled');
  clickButton(dom, '确认关联并回填工单');
  await ready(dom, document => text(dom).includes('项目已回填，请继续关联子系统。') || text(dom).includes('项目已自动回填工单，请继续核对并保存子系统关联。'), 'Pending subsystem continuation message missing');
  assert(dom.window.__pagesQa.requests.some(request => request.method === 'POST' && request.path.endsWith('/complete')), 'Project completion POST missing');
  assert(dom.window.__pagesQa.requests.every(request => request.method === 'GET' || request.path.endsWith('/complete')), 'Unexpected execution or notification write');
  dom.window.close();

  dom = await context('association-debug-subsystem');
  await ready(dom, document => text(dom).includes('已关联项目，待补齐：关联子系统'), 'Pending subsystem badge missing');
  assert(text(dom).includes('项目已自动回填工单，请继续核对并保存子系统关联。'), 'Existing subsystem continuation copy missing');
  await ready(dom, document => !!document.querySelector('[aria-label="子系统关联"]'), 'Subsystem association panel missing');
  dom.window.close();

  dom = await context('association-no-debug-missing');
  await ready(dom, document => !!document.querySelector('[data-testid="association-missing-fields"]'), 'No-debug association guide missing');
  const noDebugMissing = [...dom.window.document.querySelectorAll('[data-testid="association-missing-fields"] li')].map(item => item.textContent.trim());
  assert(noDebugMissing.length === 1 && noDebugMissing[0].includes('关联项目'), 'No-debug guide included execution preparation fields');
  assert(!dom.window.document.querySelector('#association-operator-info'), 'No-debug scenario exposed operator editor');
  assert(!text(dom).includes('运营方/管理方（必填）'), 'No-debug scenario showed operator required');
  assert(!text(dom).includes('三项齐备后调试执行才会推送'), 'No-debug scenario showed execution gating');
  dom.window.close();
  console.log(`PASS ${checks} page alignment actual-component DOM checks`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});\n