const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const React = require(path.resolve('node_modules/react'));
const { renderToStaticMarkup } = require(path.resolve('node_modules/react-dom/server'));

const root = process.cwd();
const ts = require(path.resolve('node_modules/typescript'));
const originalCreateElement = React.createElement;
React.createElement = (type, ...args) => {
  if (type === undefined) console.log('undefined element stack', new Error().stack);
  return originalCreateElement(type, ...args);
};
const jsxRuntime = require(path.resolve('node_modules/react/jsx-runtime'));
const jsxTypes = [];
const tracedJsxRuntime = Object.fromEntries(Object.entries(jsxRuntime).map(([name, value]) => [
  name,
  typeof value === 'function'
    ? (type, ...args) => {
      if (type === undefined) {
        console.log('recent jsx types', jsxTypes.slice(-20).map(item => typeof item === 'function' ? item.name || 'anonymous' : item));
        console.log('undefined jsx args', args[0]);
      }
      jsxTypes.push(type);
      return value(type, ...args);
    }
    : value,
]));

function render(file, imports, props) {
  const target = path.resolve(root, file);
  const loaded = new Module(target, module);
  loaded.paths = Module._nodeModulePaths(root);
  const defaultRequire = loaded.require.bind(loaded);
  const effectiveImports = { ...imports, 'react/jsx-runtime': tracedJsxRuntime };
  loaded.require = id => {
    if (Object.hasOwn(effectiveImports, id)) return effectiveImports[id];
    if (id.includes('DetailSection')) console.log('DetailSection import', { id, mock: effectiveImports['./DetailSection'] });
    return defaultRequire(id);
  };
  loaded._compile(
    ts.transpileModule(fs.readFileSync(target, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    target,
  );
  const Component = loaded.exports.default ?? loaded.exports.TicketInfoCards ?? loaded.exports.TicketInfoCard;
  return renderToStaticMarkup(React.createElement(Component, props));
}

const fullAddress = '广东省深圳市南山区粤海街道科苑南路3331号阿里巴巴大厦';
const providerHtml = render('client/src/delivery/ProviderAssignmentDetails.tsx', {
  './DeliveryReadonlyFields': { __esModule: true, default: () => null },
  './legacy/pages/tickets/format': { formatDateTime: () => '2026-12-16' },
  './BriefingFile': { briefingFile: () => null },
  '@shared/provider-assignment': {},
  '@shared/delivery-source/delivery-fields': { ACCEPTANCE_REQUIREMENT_LABELS: { online: '线上' } },
  '@shared/delivery-source/debug-mode': { debugModeLabel: () => '需调试' },
  './legacy/components/business-ui/user-display': { __esModule: true, default: ({ value }) => React.createElement('span', null, value) },
  '@lark-apaas/client-toolkit/components/UniversalLink': { UniversalLink: ({ children }) => React.createElement('a', null, children) },
}, {
  data: {
    ticketNo: 'SC-TEST-01',
    createdAt: '2026-12-16T08:00:00Z',
    document: {
      ticketNo: 'SC-TEST-01',
      title: '查看工单',
      projectName: '测试项目',
      contractNo: 'CT-1',
      source: {},
      needConstruction: true,
      debugMode: 'onsite',
      materialRows: [],
      subsystems: [],
      values: {
        serviceLevel: '标准',
        serviceAddress: fullAddress,
        province: '广东省',
        city: '深圳市',
        district: '南山区',
        town: '粤海街道',
        longitude: 113.955707,
        latitude: 22.541793,
        parkingContact: '联系人',
        parkingContactPhone: '19900000001',
        operatorInfo: '',
        plannedConstructionStart: '',
        plannedConstructionEnd: '',
        constructionProjectList: '',
        debugProjectList: '',
        acceptanceFiles: [],
      },
      people: [],
    },
    people: [],
  },
});
assert.ok(providerHtml.includes('SC-TEST-01'));
assert.match(fs.readFileSync(path.join(root, 'client/src/delivery/ProviderAssignmentDetails.tsx'), 'utf8'), /<DeliveryReadonlyFields document=\{d\}/);
assert.ok(!providerHtml.includes('详细地址'));
assert.ok(!providerHtml.includes('广东省深圳市南山区粤海街道科苑南路3331号阿里巴巴大厦广东省深圳市南山区粤海街道科苑南路3331号阿里巴巴大厦'));

const providerDocument = {
  projectId: 'project-1',
  projectName: '测试项目',
  contractNo: 'CT-1',
  source: { serviceLevel: '标准' },
  needConstruction: true,
  debugMode: 'onsite',
  projectManagerName: '项目负责人',
  materialRows: [],
  values: {
    serviceLevel: '标准',
    serviceAddress: fullAddress,
    province: '广东省',
    city: '深圳市',
    district: '南山区',
    town: '粤海街道',
    longitude: 113.955707,
    latitude: 22.541793,
    parkingContact: '联系人',
    parkingContactPhone: '19900000001',
    operatorInfo: '',
    plannedConstructionStart: null,
    plannedConstructionEnd: null,
    constructionChecklistUrl: '',
    constructionProjectList: '',
    debugProjectList: '',
  },
};
const readonlyHtml = render('client/src/delivery/DeliveryReadonlyFields.tsx', {
  'react-router-dom': { Link: ({ children }) => React.createElement('a', null, children) },
  '@lark-apaas/client-toolkit/components/UniversalLink': { UniversalLink: ({ children }) => React.createElement('a', null, children) },
  '@shared/delivery-source/delivery-fields': { ACCEPTANCE_REQUIREMENT_LABELS: { online: '线上' } },
  '@shared/delivery-source/debug-mode': { debugModeLabel: () => '需调试' },
  './BriefingFile': { briefingFile: () => null },
  './legacy/components/business-ui/user-display': { __esModule: true, default: () => null },
  './legacy/pages/tickets/format': { formatDateTime: () => '2026-12-16' },
  '@/components/ui/card': {
    Card: ({ children }) => React.createElement('section', null, children),
    CardContent: ({ children }) => React.createElement('div', null, children),
    CardHeader: ({ children }) => React.createElement('header', null, children),
    CardTitle: ({ children }) => React.createElement('h2', null, children),
  },
}, { document: providerDocument });
assert.equal(readonlyHtml.split('<dt class="text-xs text-muted-foreground">服务地址</dt>').length - 1, 1);
assert.ok(readonlyHtml.includes(fullAddress));
assert.ok(!readonlyHtml.includes('详细地址'));
assert.ok(!readonlyHtml.includes('>省</dt>'));
assert.ok(!readonlyHtml.includes('经纬度'));

const ticket = {
  ticketType: 'delivery',
  ticketNo: 'SC-TEST-02',
  title: '交付工单',
  status: 'in_progress',
  currentNode: 'construction',
  projectName: '测试项目',
  province: '广东省',
  city: '深圳市',
  district: '南山区',
  serviceAddress: fullAddress,
  assistantStaffIds: [],
};
const infoCardsHtml = render('client/src/delivery/legacy/pages/ticket-detail/TicketInfoCards.tsx', {
  'react-router-dom': { Link: ({ children }) => React.createElement('a', null, children) },
  '@tanstack/react-query': { useQuery: () => ({ data: [] }) },
  '@shared/delivery-source/api.interface': {
    ACCEPT_MODE_LABELS: {},
    DELIVERY_NODE_LABELS: { construction: '施工' },
    FAULT_REASON_LABELS: {},
    TICKET_SOURCE_LABELS: { manual: '手动' },
    WARRANTY_STATE_LABELS: {},
  },
  '@client/src/delivery/legacy/api/archive': { listStaffOptions: async () => [] },
  './DetailSection': {
    __esModule: true,
    DetailSection: ({ title, children }) => React.createElement('section', null, React.createElement('h2', null, title), children),
    default: ({ title, children }) => React.createElement('section', null, React.createElement('h2', null, title), children),
  },
  '@client/src/delivery/legacy/pages/tickets/format': { formatDateTime: () => '2026-12-16' },
  '@lark-apaas/client-toolkit/components/UniversalLink': { UniversalLink: ({ children }) => React.createElement('a', null, children) },
  '@client/src/delivery/legacy/components/ui/image': { Image: () => null },
}, { ticket });
assert.ok(infoCardsHtml.includes('服务地址'));
assert.ok(infoCardsHtml.includes(fullAddress));
assert.ok(!infoCardsHtml.includes('省市区'));

const mobileCardHtml = render('client/src/delivery/legacy/pages/m/components/TicketInfoCard.tsx', {
  'lucide-react': { Phone: () => null },
  '@client/src/delivery/legacy/components/ticket/badges': {
    TicketPriorityBadge: () => null,
    TicketStatusBadge: () => null,
    TicketTypeBadge: () => null,
  },
  '@shared/delivery-source/api.interface': {},
  '../utils': { formatDateTime: () => '2026-12-16' },
  '@lark-apaas/client-toolkit/components/UniversalLink': { UniversalLink: ({ children }) => React.createElement('a', null, children) },
}, { ticket });
assert.ok(mobileCardHtml.includes(fullAddress));
assert.ok(!mobileCardHtml.includes(fullAddress + fullAddress));

const emptyMobileHtml = render('client/src/delivery/legacy/pages/m/components/TicketInfoCard.tsx', {
  'lucide-react': { Phone: () => null },
  '@client/src/delivery/legacy/components/ticket/badges': {
    TicketPriorityBadge: () => null,
    TicketStatusBadge: () => null,
    TicketTypeBadge: () => null,
  },
  '@shared/delivery-source/api.interface': {},
  '../utils': { formatDateTime: () => '2026-12-16' },
  '@lark-apaas/client-toolkit/components/UniversalLink': { UniversalLink: ({ children }) => React.createElement('a', null, children) },
}, { ticket: { ...ticket, serviceAddress: null } });
assert.ok(emptyMobileHtml.includes('未填写地址'));
assert.ok(!emptyMobileHtml.includes('广东省深圳市南山区'));

console.log(JSON.stringify({ ok: true, providerHtmlLength: providerHtml.length, infoCardsHtmlLength: infoCardsHtml.length, emptyAddressUsesFallback: true, writes: 0 }, null, 2));
