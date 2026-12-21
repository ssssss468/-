require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, 'navigator', {
  value: dom.window.navigator,
  configurable: true,
});
globalThis.Event = dom.window.Event;
globalThis.MouseEvent = dom.window.MouseEvent;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.HTMLInputElement = dom.window.HTMLInputElement;
globalThis.HTMLTextAreaElement = dom.window.HTMLTextAreaElement;
globalThis.HTMLIFrameElement = dom.window.HTMLIFrameElement;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const router = require('react-router-dom');
const { MemoryRouter } = router;
const { createRoot } = require('react-dom/client');
const act = React.act;
const root = path.resolve(__dirname, '..');

const requests = [];
let association;
let projectOptions;
let deliveryDocumentFixture;
const detail = {
  ticketNo: 'SC-RESIDENT', title: '标题', readonlyDetails: {
    version: 1, sections: [], materialRows: [],
  }, statusLabel: '进行中', currentNode: null, contractNo: '', contractName: '', salesName: '', serviceLevel: '', constructionText: '', debugText: '', acceptanceText: '', orderNo: '', serviceAddress: '', parkingContact: '', parkingContactPhone: '', operatorInfo: '', plannedConstructionStart: '', plannedConstructionEnd: '', projectManager: '',
};
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@client/')) name = path.join(root, 'client', name.slice(8));
  if (name.startsWith('@/')) name = path.join(root, 'client/src', name.slice(2));
  if (name.startsWith('@shared/')) name = path.join(root, 'shared', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(
  fs.readFileSync(file, 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } },
).outputText, file);
require.extensions['.tsx'] = (module, file) => module._compile(ts.transpileModule(
  fs.readFileSync(file, 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } },
).outputText, file);

const element = (tag, props) => ({ children }) => React.createElement(tag, props, children);
const originalLoad = Module._load;
Module._load = function (name, parent, ...rest) {
  if (name.endsWith('.css')) return {};
  if (name === '@tanstack/react-query') return {
    useQuery: options => ({
      data: options.queryKey[0] === 'delivery-fields'
        ? deliveryDocumentFixture
        : options.queryKey[0] === 'association-ticket'
          ? detail
          : options.queryKey[0] === 'association-projects'
            ? projectOptions
            : options.queryKey[0] === 'subsystem-association'
              ? {
                  ticketId: 'order',
                  revision: 1,
                  canEdit: false,
                  lockedReason: '',
                  selected: [],
                  items: [],
                  hasMore: false,
                }
              : association,
      isLoading: false,
      isError: false,
      isFetching: false,
    }),
    useQueryClient: () => ({ invalidateQueries: async () => undefined }),
    useMutation: () => ({ isPending: false, mutate() {} }),
  };
  if (name === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return {
    axiosForBackend: {
      get: async url => {
        requests.push(['get', url]);
        return { data: url.endsWith('/projects') ? projectOptions : url.endsWith('/ticket') ? detail : association };
      },
      post: async (url, body) => {
        requests.push(['post', url, body]);
        const error = new Error('conflict');
        error.response = { status: 409 };
        throw error;
      },
    },
  };
  if (name === '@lark-apaas/client-toolkit/components/UniversalLink') return {
    UniversalLink: ({ children }) => React.createElement('a', null, children),
  };
  if (name === 'sonner') return { toast: () => undefined };
  if (name === 'react-router-dom') return {
    ...router,
    useParams: () => ({ id: 'order' }),
    useSearchParams: () => [new URLSearchParams(), () => {}],
  };
  if (name.endsWith('components/ui/button') || name.endsWith('components/ui/button.tsx')) return {
    Button: function Button(props) {
      if (props.asChild) return React.createElement(React.Fragment, null, props.children);
      return React.createElement('button', props);
    },
  };
  if (name.endsWith('components/ui/popover')) return {
    Popover: element('div'),
    PopoverContent: element('div'),
    PopoverTrigger: element('div'),
  };
  if (name.endsWith('components/ui/collapsible')) return {
    Collapsible: element('div'),
    CollapsibleContent: element('div'),
    CollapsibleTrigger: element('div'),
  };
  if (name.endsWith('components/ui/dialog')) return new Proxy({}, {
    get: (_target, key) => key === '__esModule' ? false : element('section'),
  });
  if (name.endsWith('components/ui/textarea')) return { Textarea: props => React.createElement('textarea', props) };
  if (name.endsWith('business-ui/api/users/queries')) return {
    useUsersByIds: () => ({ data: [] }),
  };
  if (name.endsWith('business-ui/user-display')) return { UserDisplay: () => null };
  if (name.endsWith('business-ui/api/users/service')) return { UserService: class {} };
  return originalLoad.call(this, name, parent, ...rest);
};

const { default: ProjectAssociationPage } = require('../client/src/delivery/ProjectAssociationPage.tsx');
const { default: DeliveryFieldsPanel } = require('../client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx');
const { default: WorkInfoDetails } = require('../client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx');

const click = async (container, text) => {
  const node = [...container.querySelectorAll('button')].find(item => item.textContent === text);
  assert.ok(node, `Missing button:${text}`);
  await act(async () => node.click());
};
const input = async (container, id, value) => {
  const node = [...container.querySelectorAll('textarea')].find(item => item.id === id);
  assert.ok(node, `Missing textarea:${id}`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const render = async (Component, props) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(React.createElement(MemoryRouter, null, React.createElement(Component, props)));
  });
  return container;
};
const renderAssociationPage = async () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    createRoot(container).render(React.createElement(
      MemoryRouter,
      { initialEntries: ['/delivery/associate/order'] },
      React.createElement(ProjectAssociationPage),
    ));
  });
  return container;
};
const clickButton = async (container, text) => {
  const node = [...container.querySelectorAll('button')]
    .find(item => item.textContent.includes(text));
  assert.ok(node, `Missing button:${text}`);
  await act(async () => node.click());
};

const readonlyDetails = projectName => ({
  version: 1,
  sections: [{ key: 'base', title: '基础信息', fields: [{ key: 'projectName', label: '项目名称', value: projectName }] }],
  materialRows: [],
});
const deliveryDocument = projectName => ({
  ticketId: 'order', revision: 1, contractId: null, contractNo: null,
  projectId: projectName ? 'project' : null, projectName, projectAddress: null,
  projectManagerName: null, erpOrderNo: null, needConstruction: false,
  debugMode: 'none', surveyTicketNo: null, materialRows: [], surveyAttachments: [],
  source: { salesUserId: '', salesName: '', serviceLevel: '', surveyTicketNo: '', acceptanceRequirement: null, materialList: '', materialOrderNo: '', surveyAttachmentNo: '' },
  values: { operatorInfo: '', parkingContact: '', parkingContactPhone: '', plannedConstructionStart: '', plannedConstructionEnd: '', constructionStaffId: '', debugStaffId: '', assistDebugStaffId: '', subsystemIds: [], subsystemCounts: [] },
  providerStaffNames: { constructionStaffName: null, debugStaffName: null, assistDebugStaffName: null, constructionTeamName: null, constructionContactPhone: null, debugTeamName: null, debugContactPhone: null, debugExternal: false },
  subsystems: [], missingFields: [], readonlyDetails: readonlyDetails(projectName || '尚未关联项目'),
});
const ticket = { id: 'order', ticketType: 'delivery', status: 'in_progress', currentNode: 'construction' };
deliveryDocumentFixture = deliveryDocument(null);
const associationDocument = overrides => ({
  job: { state: 'complete', name: 'manager', card: 'sent', projectRecordId: 'recOld' },
  ticketNo: 'SC-RESIDENT', revision: 1, canComplete: false, canRetry: false,
  gridAssociation: true, projectRecordId: 'recOld', projectName: '旧项目',
  canChange: true, changeLockedReason: '', canAssociateSubsystems: false,
  subsystemLockedReason: '', operatorRequired: false, operatorInfo: null,
  canEditOperator: false, externalDebugProviderMode: false, ...overrides,
});
projectOptions = {
  items: [
    { id: 'recOld', name: '旧项目', address: '旧地址' },
    { id: 'recNew', name: '新项目', address: '新地址' },
  ],
  next: null,
};

test('PC 与 H5 项目名称旁按钮常驻且文案随关联状态切换', async () => {
  for (const projectName of [null, '旧项目']) {
    deliveryDocumentFixture = deliveryDocument(projectName);
    const pc = (await render(DeliveryFieldsPanel, { ticket, document: deliveryDocumentFixture })).outerHTML;
    assert.match(pc, /data-delivery-readonly-fields/);
    assert.match(pc, new RegExp(projectName ? '变更项目' : '关联项目'));

    const h5 = (await render(WorkInfoDetails, {
      work: {
        id: 'order', ticketNo: 'SC-RESIDENT', projectName, serviceAddress: null,
        context: { title: '标题', status: 'in_progress', currentNode: null },
        info: { readonlyDetails: readonlyDetails(projectName || '尚未关联项目'), records: [], subsystems: [] },
      },
      allowProjectAction: true,
    })).textContent;
    assert.match(h5, new RegExp(projectName ? '变更项目' : '关联项目'));
  }
});

test('关联页按服务端许可渲染可办理、只读原因和终态锁定三形态', async () => {
  const cases = [
    [true, '', '可变更', '你可以选择新的项目档案并填写变更原因。'],
    [false, '仅管理人员、项目负责人或当前内部调试人员可变更项目', '不可变更', '仅管理人员、项目负责人或当前内部调试人员可变更项目'],
    [false, '终态工单仅管理员可变更项目', '不可变更', '终态工单仅管理员可变更项目'],
  ];
  for (const [canChange, reason, badge, permission] of cases) {
    association = associationDocument({ canChange, changeLockedReason: reason });
    const html = (await renderAssociationPage()).outerHTML;
    assert.match(html, /当前项目/);
    assert.match(html, /旧项目/);
    assert.match(html, new RegExp(badge));
    assert.match(html, new RegExp(permission));
    assert.equal(html.includes('project-change-reason'), canChange);
  }
});

test('变更表单必填且相同项目在本地阻止提交', async () => {
  association = associationDocument();
  const page = await renderAssociationPage();
  const submit = () => [...page.querySelectorAll('button')].find(node => node.textContent === '确认变更项目');
  assert.equal(submit().disabled, true);

  await input(page, 'project-change-reason', '  项目迁移  ');
  await clickButton(page, '请选择项目档案中的项目');
  await clickButton(page, '旧项目');
  const submitNode = submit();
  assert.ok(submitNode, 'Submit button missing');
  assert.equal(submitNode.disabled, true);
  assert.match(page.textContent, /新项目不能与当前项目相同/);
  assert.equal(requests.filter(([method]) => method === 'post').length, 0);
});

test('409 变更冲突刷新最新资料并保留选择与原因', async () => {
  association = associationDocument();
  const page = await renderAssociationPage();
  const submit = () => [...page.querySelectorAll('button')].find(node => node.textContent === '确认变更项目');
  await input(page, 'project-change-reason', '项目迁移');
  await clickButton(page, '请选择项目档案中的项目');
  await clickButton(page, '新项目');
  await click(page, '确认变更项目');
  assert.deepEqual(requests.at(-1), ['post', '/api/delivery-migrated/project-association/order/change', {
    projectRecordId: 'recNew', revision: 1, reason: '项目迁移',
  }]);
});

test('首次关联保持既有表单且不渲染变更模式控件', async () => {
  association = associationDocument({
    job: { state: 'pending', name: 'manager', card: 'sent' },
    projectRecordId: null, projectName: null, canChange: false, canComplete: true,
  });
  const html = (await renderAssociationPage()).textContent;
  assert.match(html, /请选择项目档案中的项目/);
  assert.match(html, /确认关联并回填工单/);
  assert.doesNotMatch(html, /当前项目|project-change-reason|确认变更项目/);
});
