const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '../../..');
const ts = require(path.join(root, 'node_modules/typescript'));

function transpile(file, requireOverride) {
  const loaded = new Module(file, module);
  loaded.paths = Module._nodeModulePaths(root);
  const defaultRequire = loaded.require.bind(loaded);
  loaded.require = name => name.startsWith('node:') || name === 'zod' ? defaultRequire(name) : requireOverride(name);
  loaded._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        experimentalDecorators: true,
      },
    }).outputText,
    file,
  );
  return loaded.exports;
}

function tableProxy(name) {
  return new Proxy({ tableName: name }, {
    get(target, key) {
      if (key === 'tableName') return target.tableName;
      return `${name}.${String(key)}`;
    },
  });
}

async function checkMobileWorkController() {
  const schema = Object.fromEntries(['ticket', 'staff', 'sysParam'].map(name => [name, tableProxy(name)]));
  const row = {
    id: 'ticket-1',
    ticketNo: 'SC-TEST-01',
    ticketType: 'delivery',
    serviceAddress: '历史完整地址',
    deliveryFields: { serviceAddress: '广东省深圳市南山区粤海街道测试路1号' },
    createdAt: new Date('2026-12-16T08:00:00Z'),
  };
  const db = {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: () => Promise.resolve([row]),
        }),
      }),
    }),
  };
  const briefing = { actor: async () => 'staff-1' };
  const support = {
    getTicketOrThrow: async () => row,
    mapTicketItems: async () => [{ projectName: '测试项目' }],
    loadStaffNames: async () => ({}),
  };
  const fields = {
    get: async () => ({
      projectName: '测试项目',
      values: row.deliveryFields,
    }),
  };
  const acceptance = { candidateIds: async () => [], plannedTask: async () => null };
  const debugging = { state: async () => ({}) };
  const controllerPath = path.join(root, 'server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts');
  const ControllerModule = transpile(controllerPath, name => {
    if (name === '@nestjs/common') {
      const classDecorator = () => target => target;
      const parameterDecorator = () => () => {};
      return {
        Controller: classDecorator,
        NeedLogin: classDecorator,
        Get: classDecorator,
        Header: classDecorator,
        Param: parameterDecorator,
        Req: parameterDecorator,
        Inject: parameterDecorator,
        ForbiddenException: class ForbiddenException extends Error {},
      };
    }
    if (name === '@lark-apaas/fullstack-nestjs-core') return { DRIZZLE_DATABASE: 'db', NeedLogin: () => target => target };
    if (name === 'drizzle-orm') return {
      and: (...items) => ['and', ...items],
      desc: value => ['desc', value],
      eq: (left, right) => ['eq', left, right],
      inArray: (left, right) => ['in', left, right],
      or: (...items) => ['or', ...items],
      sql: strings => strings.join(''),
    };
    if (name.endsWith('/database/schema')) return schema;
    if (name === '@shared/delivery-source/delivery-fields') return { readDeliveryFieldValues: values => values };
    if (name === './mobile-work.info') return { mobileWorkInfo: () => ({}), mobileWorkStaffIds: () => ({}) };
    if (name === './mobile-work.tasks') return { mobileTasks: () => [{ id: 'construction', label: '施工' }] };
    throw new Error(`Unexpected mobile-work import: ${name}`);
  });
  const Controller = ControllerModule.MobileWorkController;
  const controller = new Controller(db, briefing, support, fields, acceptance, debugging);
  const request = { userContext: { userId: 'worker-1' } };
  const list = await controller.list(request);
  const detail = await controller.detail('ticket-1', request);
  assert.equal(list.length, 1);
  assert.equal(list[0].serviceAddress, '广东省深圳市南山区粤海街道测试路1号');
  assert.equal(detail.serviceAddress, '广东省深圳市南山区粤海街道测试路1号');
  assert.notEqual(detail.serviceAddress, '历史完整地址');
  return { listMatchesDetail: true, storedAddressUsed: true };
}

async function checkProjectAssociationTicketView() {
  const schema = Object.fromEntries(['ticket', 'contract', 'sysParam', 'serviceProject', 'ticketLog', 'staff'].map(name => [name, tableProxy(name)]));
  const job = { state: 'pending', card: 'pending', target: 'group', chatId: 'oc-test' };
  const row = {
    id: 'ticket-2',
    ticketNo: 'SC-TEST-02',
    title: '关联查看工单',
    status: 'pending_project',
    currentNode: 'project',
    needConstruction: true,
    dispatchMode: 'onsite',
    contractId: null,
    projectId: null,
    serviceAddress: '广东省 佛山市 禅城区 旧拼接地址',
    deliveryFields: {
      manualSource: { salesName: '销售' },
      serviceAddress: '广东省佛山市禅城区祖庙街道测试路2号',
      projectManagerStaffId: 'staff-1',
      parkingContact: '联系人',
      parkingContactPhone: '19900000001',
    },
  };
  const db = {
    select: () => ({
      from: table => ({
        where: () => Promise.resolve(
          table === schema.sysParam ? [{ paramValue: JSON.stringify(job) }] :
          table === schema.ticket ? [row] :
          table === schema.staff ? [{ name: '项目负责人' }] : [],
        ),
      }),
    }),
  };
  const bot = { groupMember: async () => true };
  const auth = { getBatchLarkUserIds: async () => ['platform-user'] };
  const servicePath = path.join(root, 'server/modules/delivery/project-association.service.ts');
  const ServiceModule = transpile(servicePath, name => {
    if (name === '@shared/delivery-source/debug-mode') return { debugModeLabel: () => '需调试' };
    if (name === './provider-assignment.service') return { ProviderAssignmentService: class {} };
    if (name === './debug-task-notification.service') return { DebugTaskNotificationService: class {} };
    if (name === './legacy/modules/ticket/acceptance-execution.service') return { AcceptanceExecutionService: class {} };
    if (name === './legacy/modules/ticket/delivery-fields.service') return { DeliveryFieldsService: class {} };
    if (name === '@shared/delivery-association') return { associationGroupConfigSchema: { parse: value => value } };
    if (name === './delivery-bot.service') return { DeliveryBotService: class {} };
    if (name === '@nestjs/common') return {
      Injectable: () => target => target,
      Inject: () => () => {},
      BadRequestException: class BadRequestException extends Error {},
      ForbiddenException: class ForbiddenException extends Error {},
      ConflictException: class ConflictException extends Error {},
    };
    if (name === '@lark-apaas/fullstack-nestjs-core') return { AuthNPaasService: class {}, DRIZZLE_DATABASE: 'db' };
    if (name === 'drizzle-orm') return {
      and: (...items) => ['and', ...items],
      eq: (left, right) => ['eq', left, right],
      sql: strings => strings.join(''),
    };
    if (name === './base-reader.service') return { DeliveryBaseReader: class {} };
    if (name === '../service-center/base-value') return { text: value => value ?? '', ids: () => [] };
    if (name.endsWith('/database/schema')) return schema;
    if (name === '@shared/delivery-source/delivery-fields') return {
      readDeliveryFieldValues: values => values,
      readContractDeliverySource: value => value,
      ACCEPTANCE_REQUIREMENT_LABELS: { online: '线上' },
    };
    if (name === '@shared/delivery-source/api.interface') return { TICKET_STATUS_LABELS: { pending_project: '待关联项目' } };
    throw new Error(`Unexpected project-association import: ${name}`);
  });
  const Service = ServiceModule.ProjectAssociationService;
  const service = new Service(db, {}, bot, auth, {}, {}, {}, {});
  const view = await service.ticketView('ticket-2', 'worker', []);
  assert.equal(view.serviceAddress, '广东省佛山市禅城区祖庙街道测试路2号');
  assert.ok(!view.serviceAddress.includes('旧拼接地址'));
  assert.equal(view.projectManager, '项目负责人');
  return { associationUsesStoredAddress: true, noRegionPrefix: true };
}

function checkDisplaySources() {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const fieldsPanel = read('client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx');
  assert.match(fieldsPanel, /label="服务地址"/);
  assert.ok(!/ReadField\s+label="详细地址"/.test(fieldsPanel));
  assert.ok(!/ReadField label="省"/.test(fieldsPanel));

  const provider = read('client/src/delivery/ProviderAssignmentDetails.tsx');
  assert.match(provider, /<DeliveryReadonlyFields document=\{d\}\/>/);
  assert.ok(!/\['省', v\.province\]/.test(provider));
  assert.ok(!/\['详细地址', v\.serviceAddress\]/.test(provider));

  const readonlyFields = read('client/src/delivery/DeliveryReadonlyFields.tsx');
  assert.match(readonlyFields, /\['服务地址', v\.serviceAddress\]/);
  assert.ok(!/\['省', v\.province\]/.test(readonlyFields));
  assert.ok(!/\['详细地址', v\.serviceAddress\]/.test(readonlyFields));
  assert.ok(/\['经纬度', v\.longitude/.test(readonlyFields));

  const associationPage = read('client/src/delivery/ProjectAssociationPage.tsx');
  assert.match(associationPage, /label="服务地址"/);

  const ticketCards = read('client/src/delivery/legacy/pages/ticket-detail/TicketInfoCards.tsx');
  assert.match(ticketCards, /isDelivery\s*\?\s*Boolean\(ticket\.serviceAddress\)/);
  assert.match(ticketCards, /InfoRow label="服务地址" value=\{text\(ticket\.serviceAddress\)\}/);

  const mobileHome = read('client/public/mobile-delivery-home.html');
  assert.match(mobileHome, /\['服务地址', v\.serviceAddress \|\| t\.serviceAddress\]/);
  assert.ok(!mobileHome.includes("['省/市/区'"));
  assert.ok(!mobileHome.includes("['详细地址', t.address]"));

  const changeLog = read('server/modules/delivery/legacy/modules/ticket/delivery-change-log.ts');
  assert.match(changeLog, /serviceAddress: '服务地址'/);
  return { sourceContractsPass: true };
}

(async () => {
  const mobile = await checkMobileWorkController();
  const association = await checkProjectAssociationTicketView();
  const source = checkDisplaySources();
  console.log(JSON.stringify({ ok: true, mobile, association, source, writes: 0 }, null, 2));
})().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
