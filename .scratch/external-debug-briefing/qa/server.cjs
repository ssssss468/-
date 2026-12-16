const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const root = path.resolve(__dirname, '../../..');
// Read the latest notification source without changing the shared dist tree.
const Module = require('node:module'), swc = require('@swc/core');
const originalJs = Module._extensions['.js'];
const notificationJs = path.join(root, 'dist/server/modules/delivery/debug-task-notification.service.js');
Module._extensions['.js'] = function(mod, file) {
  if (file === notificationJs) {
    const source = path.join(root, 'server/modules/delivery/debug-task-notification.service.ts');
    const compiled = swc.transformFileSync(source, {
      jsc: { parser: { syntax: 'typescript', decorators: true }, target: 'es2022',
        transform: { legacyDecorator: true, decoratorMetadata: true } },
      module: { type: 'commonjs' },
    });
    return mod._compile(compiled.code, file);
  }
  return originalJs(mod, file);
};
const shared = require(path.join(root, 'tests/debugging-transfer.test.cjs'));
const { MobileWorkController } = require(path.join(root, 'dist/server/modules/delivery/legacy/modules/ticket/mobile-work.controller'));
const { readDeliveryFieldValues, readContractDeliverySource } = require(path.join(root, 'dist/shared/delivery-source/delivery-fields'));
const { debuggingState } = require(path.join(root, 'dist/shared/delivery-source/debugging-execution'));
let state, requestId, actor = 'construction-group', traffic = [], sends = [];
let failNextGet = false, failGetAfterPost = false, getDelayMs = 0, postDelayMs = 0;
async function reset(options = {}) {
  state = shared.fixture({ externalBound: options.bound !== false });
  actor = 'construction-group'; traffic = []; sends = [];
  failNextGet = !!options.failNextGet; failGetAfterPost = false;
  getDelayMs = 0; postDelayMs = 0;
  const row = state.data.dly_ticket[0];
  row.createdAt = new Date('2026-12-16T00:00:00Z');
  row.serviceAddress = '广东省佛山市禅城区独立联验地址';
  if (options.prefill) Object.assign(row.deliveryFields, {
    debugProjectList: shared.selectedBriefing.name, debugProjectListUrl: shared.selectedBriefing.url,
  });
  if (options.badUrl) Object.assign(row.deliveryFields, {
    debugProjectList: shared.selectedBriefing.name, debugProjectListUrl: 'https://invalid.example/forged.pdf',
  });
  if (options.longTitle) row.title = '外部调试交底资料填写验证：' + '真实工单资料'.repeat(12);
  const send = state.bot.associationCard;
  state.bot.associationCard = async (...args) => {
    sends.push({ args: structuredClone(args), databaseAtSend: structuredClone(state.data) });
    return send(...args);
  };
  ({ requestId } = await state.service.requestExternal(shared.id, { revision: 0 }, 'source', false));
  return { id: shared.id, requestId, url: '/delivery/debugging-transfer/' + shared.id + '/' + requestId,
    external: shared.external, files: shared.DEBUG_BRIEFING_FILES, construction: shared.CONSTRUCTION_BRIEFING_FILES };
}
function mobile() {
  const briefing = { actor: async user => state.data.dly_staff.find(p => p.platformUserId === user)?.id };
  const support = { ...state.support, loadStaffNames: async ids =>
    new Map(state.data.dly_staff.filter(p => ids.includes(p.id)).map(p => [p.id, p.name])) };
  // External aggregate dependency adapter: fields are parsed from the persisted row,
  // never from request input or a forced expected response. Controller/tasks/info are actual production code.
  const fields = { get: async () => ({
    values: readDeliveryFieldValues(state.data.dly_ticket[0].deliveryFields),
    source: readContractDeliverySource({}), projectName: '隔离项目',
    projectManagerName: '隔离项目经理', needConstruction: false, debugMode: 'onsite', subsystems: [],
  }) };
  const debugging = { state: async () => debuggingState.parse({}) };
  return new MobileWorkController(state.db, briefing, support, fields, { plannedTask: async () => null }, debugging);
}
function serial() { return { data: state.data, messages: state.messages, sends, reads: state.reads, traffic, requestId }; }
async function body(req) { let text = ''; for await (const chunk of req) text += chunk; return text ? JSON.parse(text) : {}; }
const app = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const json = (status, value) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); };
  try {
    if (url.pathname === '/qa/reset') return json(200, await reset(await body(req)));
    if (url.pathname === '/qa/state') return json(200, serial());
    if (url.pathname === '/qa/control') {
      const input = await body(req);
      if (input.actor) actor = input.actor === 'external' ? state.data.dly_staff.find(p => p.id === shared.external).platformUserId : input.actor;
      if (input.revision) state.data.dly_ticket[0].deliveryRevision++;
      if (input.expireSource) state.data.dly_ticket[0].deliveryFields.debugStaffId = shared.replacement;
      if (input.revoke) state.directory.providers[0].fields['准入状态'] = '待审批';
      if (input.failDirectory) state.directory.failKey = 'providerContacts';
      if (input.restoreDirectory) state.directory.failKey = null;
      if (input.failCas) state.notifications.completeExternalTransfer = async () => [];
      if (input.failNextGet) failNextGet = true;
      if (input.failGetAfterPost) failGetAfterPost = true;
      if (input.getDelayMs !== undefined) getDelayMs = input.getDelayMs;
      if (input.postDelayMs !== undefined) postDelayMs = input.postDelayMs;
      if (input.mutateBriefing) Object.assign(state.data.dly_ticket[0].deliveryFields, {
        debugProjectList: shared.DEBUG_BRIEFING_FILES[4].name, debugProjectListUrl: shared.DEBUG_BRIEFING_FILES[4].url,
      });
      return json(200, { actor });
    }
    if (url.pathname.startsWith('/api/')) {
      const input = req.method === 'POST' ? await body(req) : null;
      const item = { method: req.method, path: url.pathname, actor, input };
      traffic.push(item);
      try {
        let result;
        if (url.pathname.startsWith('/api/delivery-migrated/mobile-work/'))
          result = await mobile().detail(shared.id, { userContext: { userId: actor, roles: [] } });
        else if (req.method === 'POST') {
          if (postDelayMs) await new Promise(done => setTimeout(done, postDelayMs));
          result = await state.service.completeExternal(shared.id, requestId, input, actor);
          if (failGetAfterPost) { failNextGet = true; failGetAfterPost = false; }
        } else {
          if (getDelayMs) await new Promise(done => setTimeout(done, getDelayMs));
          if (failNextGet) {
            failNextGet = false;
            item.injectedFault = 'one-shot GET HTTP transport failure; real service not called on this request';
            throw Object.assign(new Error('隔离注入：转派待办GET暂时失败'), { status: 503 });
          }
          result = await state.service.externalInfo(shared.id, requestId, actor);
        }
        item.status = 200; item.result = structuredClone(result);
        return json(200, result);
      } catch (e) {
        item.status = e.getStatus?.() || e.status || 500; item.error = e.message;
        return json(item.status, { error: { message: e.message } });
      }
    }
    let file = path.join(__dirname, 'public', url.pathname);
    if (!url.pathname.startsWith('/assets/')) file = path.join(__dirname, 'public/index.html');
    if (!file.startsWith(path.join(__dirname, 'public'))) return json(403, {});
    res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(file));
  } catch (e) { json(500, { error: { message: e.message, stack: e.stack } }); }
});
app.listen(Number(process.env.QA_PORT || 18242), '127.0.0.1', () => console.log('QA ready 127.0.0.1:' + app.address().port));
