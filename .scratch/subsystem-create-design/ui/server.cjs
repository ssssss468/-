require('reflect-metadata');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { build } = require('vite');
const { createDatabase, createBase } = require('../../../tests/subsystem-create-store.cjs');
const { SubsystemCreateService } = require('../../../dist/server/modules/service-center/subsystem-create.service.js');
const { SubsystemNumberService } = require('../../../dist/server/modules/service-center/subsystem-number.service.js');
const { SubsystemCatalogService } = require('../../../dist/server/modules/service-center/subsystem-catalog.service.js');
const { DeliverySubsystemReader } = require('../../../dist/server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.js');
const { debuggingState } = require('../../../dist/shared/delivery-source/debugging-execution.js');
const { deliveryFieldValuesSchema, contractDeliverySourceSchema } = require('../../../dist/shared/delivery-source/delivery-fields.js');
const root = path.resolve(__dirname, '../../..');
const database = createDatabase();
const base = createBase();
const creation = new SubsystemCreateService(base, new SubsystemNumberService(database), database);
const catalog = new SubsystemCatalogService(base);
const reader = new DeliverySubsystemReader(null, base, catalog);
const requests = [];
let rejectNext = false;
async function main() {
  const platform = path.join(__dirname, 'platform.tsx').replaceAll('\\', '/');
  await build({
    configFile: false, publicDir: false, logLevel: 'error', cacheDir: __dirname + '/cache',
    resolve: { alias: { '@shared': path.join(root, 'shared'), '@client': path.join(root, 'client'), '@': path.join(root, 'client/src') } },
    plugins: [{ name: 'isolated-platform', enforce: 'pre', resolveId(id) {
      if (id.includes('@lark-apaas/') || id.endsWith('/RecordEditor') || id.endsWith('/business-ui/user-display') || id.endsWith('/amap-checkin')) return platform;
    } }],
    build: { outDir: __dirname + '/build', emptyOutDir: true,
      rollupOptions: { input: __dirname + '/main.tsx', output: { entryFileNames: 'app.js', assetFileNames: 'app.[ext]' } } },
  });
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const json = value => { res.setHeader('content-type', 'application/json; charset=utf-8'); res.end(JSON.stringify(value)); };
    const read = async () => { let data = ''; for await (const chunk of req) data += chunk; return JSON.parse(data || '{}'); };
    try {
      if (url.pathname === '/__evidence') return json({
        requests, writes: base.calls.filter(call => call.operation === 'create'),
        rows: [...base.rows.values()].filter(row => row.record_id !== 'recProject'),
      });
      if (url.pathname === '/__mode') {
        if (url.searchParams.get('mode') === 'lost') base.loseNextResponse();
        if (url.searchParams.get('mode') === 'reject') rejectNext = true;
        return json({ ready: true });
      }
      if (url.pathname === '/__linked') return json([...base.rows.values()]
        .filter(row => row.record_id !== 'recProject').map(row => reader.formal(row, 'project-local', null)));
      if (url.pathname.includes('/debugging/tickets/fixture')) {
        const index = Number(url.pathname.match(/fixture(\d)/)?.[1] ?? 0);
        const systems = ['停车收费系统', '车位引导系统', '路边停车系统', '人行门禁系统'];
        const types = ['ACMS', 'MPGS', 'RPMS', '云门禁'];
        const subsystem = reader.formal({record_id: 'recDebug', fields: {
          子系统编号: 'SYS-202612-009999', 业务系统名称: 'SYS-202612-009999',
          软件系统: systems[index], 软件类型: types[index], 所属项目: ['recProject'], 解决方案标签: [],
        }}, 'project-local', null);
        const at = '2026-12-16T01:00:00.000Z';
        return json({
          ticketId: 'fixture'+index, revision: 1, status: 'in_progress', currentNode: 'debugging', canEdit: true,
          state: debuggingState.parse({ appointmentAt: at, visits: [{ at, longitude: 113, latitude: 23, staffId:'isolated',userId:'isolated',outAt:null,outFile:null }] }),
          fields: {
            ticketId:'fixture'+index,revision:1,projectId:'project-local',projectName:'隔离项目',projectAddress:null,projectManagerName:null,
            contractId:null,contractNo:null,erpOrderNo:null,needConstruction:false,debugMode:'onsite',surveyTicketNo:null,
            materialRows:[],surveyAttachments:[],subsystems:[subsystem],missingFields:[],
            source:contractDeliverySourceSchema.parse({acceptanceRequirement:'none'}),
            values:deliveryFieldValuesSchema.parse({subsystemIds:[subsystem.id],operatorInfo:''}),
            providerStaffNames:{},constructionTransferState:{canTransfer:false,reason:'隔离资料'},
          },
          inspectionContext:{constructionInternal:false,checklistStatus:'not_applicable',files:[]},
        });
      }
      if (url.pathname.includes('/subsystem-association')) return json({
        ticketId:'fixture',revision:1,canEdit:false,lockedReason:'隔离资料只读',selected:[],items:[],hasMore:false,
      });
      if (url.pathname.startsWith('/api/delivery-migrated/subsystem-management')) {
        const body = req.method === 'POST' ? await read() : undefined;
        requests.push({ method: req.method, url: url.pathname + url.search, body });
        if (url.pathname.endsWith('/options')) return json(await creation.options(Object.fromEntries(url.searchParams)));
        if (req.method === 'POST') {
          if (rejectNext) { rejectNext = false; res.statusCode = 400; return json({ error: {message: '隔离真实校验失败，尚未创建'} }); }
          return json(await creation.create(body, 'isolated-admin'));
        }
        return json(await catalog.list({ ...Object.fromEntries(url.searchParams), demo: false }));
      }
      if (['/app.js', '/app.css'].includes(url.pathname)) {
        res.setHeader('content-type', url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css');
        return res.end(fs.readFileSync(__dirname + '/build' + url.pathname));
      }
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><link rel="stylesheet" href="/app.css"><script type="module" src="/app.js"></script>');
    } catch (error) {
      res.statusCode = error.getStatus?.() ?? 503;
      json({ error: {message: error.message} });
    }
  }).listen(5296, '127.0.0.1', () => console.log('Subsystem actual-component/service HTTP fixture http://127.0.0.1:5296'));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
