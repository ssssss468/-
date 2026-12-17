const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), Module = require('node:module');
const root = process.cwd(), testPath = path.join(root, 'tests/delivery-task-routing.test.cjs');
// Reuse the tested transaction fixture and execute the compiled production service.
const source = fs.readFileSync(testPath, 'utf8').split("test('项目关联/待施工")[0];
const loaded = new Module(testPath, module); loaded.filename = testPath; loaded.paths = Module._nodeModulePaths(path.dirname(testPath));
loaded._compile(source + '\nmodule.exports={fixture,id};', testPath);
const { fixture, id } = loaded.exports;
let f, logs = [];
async function reset() {
  f = fixture({ node: 'acceptance', status: 'pending_acceptance' });
  f.row.createdAt = new Date();
  const plan = await f.acceptance.plan(id);
  await f.acceptance.enqueue(f.db, id, plan, 'operator');
  f.row.deliveryFields.acceptanceFiles = [{ name: '验收原始附件.txt', filePath: 'delivery-acceptance/' + id + '/original.txt',
    url: 'http://127.0.0.1:5394/attachment/original.txt' }];
  logs = [];
}
const user = '1879439246345450';
reset().then(() => http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const send = (data, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data));
  };
  try {
    if (url.pathname === '/reset') { await reset(); return send(true); }
    if (url.pathname === '/qa') return send({ row: f.db.data.dly_ticket[0], logs, calls: f.calls.length,
      job: JSON.parse(f.db.data.dly_sys_param.find(row => row.paramKey === 'delivery-acceptance-task:' + id).paramValue) });
    if (url.pathname.startsWith('/attachment/')) {
      if (req.method === 'PUT') { for await (const _ of req) {} logs.push({ action: 'upload' }); }
      return res.end('Isolated file');
    }
    if (url.pathname.includes('/api/')) {
      if (url.pathname.includes('/acceptance/')) {
        if (req.method === 'POST') {
          let raw = ''; for await (const chunk of req) raw += chunk;
          const body = JSON.parse(raw); logs.push({ action: body.action });
          return send(await f.acceptance.command(id, body, user));
        }
        return send(await f.acceptance.get(id, user, url.pathname.includes('/manager/')));
      }
      if (url.pathname.endsWith('/context')) return send({ userId: user, staffId: 'isolated', canManage: true });
      if (url.pathname.includes('/mobile-work/')) {
        const doc = await f.acceptance.get(id, user);
        return send({ id, ticketNo: 'SC-ISOLATED', projectName: '隔离验收项目', serviceAddress: '隔离测试地址',
          createdAt: new Date().toISOString(),
          tasks: [{ id: 'acceptance', label: '验收任务', complete: doc.state === 'complete' }],
          context: { id, ticketNo: 'SC-ISOLATED', ticketType: 'delivery', currentNode: 'acceptance',
            status: f.row.status, needConstruction: false } });
      }
      return send({});
    }
    if (url.pathname === '/app.js' || url.pathname === '/app.css') {
      res.setHeader('content-type', url.pathname.endsWith('.js') ? 'text/javascript' : 'text/css');
      return res.end(fs.readFileSync(path.join(__dirname, 'preview', url.pathname.slice(1))));
    }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script type="module" src="/app.js"></script></body></html>');
  } catch (error) { send({ message: error.message }, error.getStatus?.() || 500); }
}).listen(5394, '127.0.0.1', () => console.log('Actual acceptance service and UI on isolated transaction fixture 5394')));
