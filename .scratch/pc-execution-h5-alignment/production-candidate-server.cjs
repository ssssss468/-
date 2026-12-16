// Local candidate server for production-data UI verification. It only proxies requests
// and does not create tickets, write business records, send notifications or alter data.
const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const dist = path.join(root, 'dist/client');
const port = Number(process.env.PRODUCTION_CANDIDATE_PORT || 5210);
const origin = 'https://m9odojouw5.feishuapp.com';
const appBase = '/app/app_17jva2s4uvj';
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const cookieHeader = cookies.map(item => `${item.name}=${item.value}`).join('; ');
const csrfToken = cookies.find(item => item.name === 'suda-csrf-token')?.value ?? '';

const mime = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.map', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.json', 'application/json; charset=utf-8'],
]);

function sendText(res, status, message) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(message);
}

function serveHtml(res) {
  let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  html = html.replaceAll('{{appId}}', 'app_17jva2s4uvj');
  html = html.replaceAll('{{userId}}', '');
  html = html.replaceAll('{{tenantId}}', '');
  html = html.replaceAll('{{userName}}', '苏柳方');
  html = html.replaceAll('{{csrfToken}}', csrfToken);
  html = html.replaceAll('{{environment}}', 'online');
  html = html.replaceAll('{{basename}}', appBase);
  html = html.replaceAll('{{appName}}', '艾服务候选验证');
  html = html.replaceAll('{{appDescription}}', '本地候选页面连接生产只读数据');
  html = html.replaceAll('{{appAvatar}}', '');
  res.writeHead(200, { 'content-type': mime.get('.html') });
  res.end(html);
}

function serveStatic(res, pathname) {
  const relative = pathname.slice(appBase.length).replace(/^\/+/, '');
  const file = path.resolve(dist, relative || 'index.html');
  if (!file.startsWith(path.resolve(dist))) return sendText(res, 403, 'forbidden');
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return sendText(res, 404, 'not found: ' + pathname);
  res.writeHead(200, { 'content-type': mime.get(path.extname(file)) || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

function proxyApi(req, res) {
  const options = {
    hostname: 'm9odojouw5.feishuapp.com',
    port: 443,
    path: req.url,
    method: req.method,
    headers: {
      ...req.headers,
      host: 'm9odojouw5.feishuapp.com',
      cookie: cookieHeader,
      'x-suda-csrf-token': csrfToken,
      'accept-encoding': 'identity',
    },
  };
  const request = https.request(options, proxyRes => {
    fs.appendFileSync(path.join(__dirname, 'production-candidate-http.ndjson'), JSON.stringify({
      at: new Date().toISOString(), method: req.method, path: req.url, status: proxyRes.statusCode,
    }) + '\n');
    if (req.url.includes('/storage/object/callback') && proxyRes.headers['content-type']?.includes('json')) {
      const chunks=[];
      proxyRes.on('data',chunk=>chunks.push(chunk));
      proxyRes.on('end',()=>{
        // Resolve gateway-relative download URLs against their actual production origin.
        // This keeps candidate uploads usable after the loopback preview is stopped.
        const body=Buffer.concat(chunks).toString('utf8').replace(/"downloadURL"\s*:\s*"(\/[^"]*)"/g,(_m,url)=>JSON.stringify('downloadURL')+':'+JSON.stringify(origin+url));
        const responseHeaders={...proxyRes.headers};
        delete responseHeaders['content-length'];
        res.writeHead(proxyRes.statusCode||502,responseHeaders);
        res.end(body);
      });
      return;
    }
    res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
    proxyRes.pipe(res);
  });
  request.on('error', error => sendText(res, 502, 'proxy error: ' + error.message));
  req.pipe(request);
}

const server = http.createServer((req, res) => {
  const pathname = req.url.split('?')[0];
  if (pathname.startsWith(`${appBase}/api/`) || pathname.startsWith('/spark/') || pathname.startsWith(`${appBase}/__runtime__/`)) return proxyApi(req, res);
  if (pathname.startsWith(`${appBase}/assets/`)) return serveStatic(res, pathname);
  if (pathname === `${appBase}/` || pathname.startsWith(`${appBase}/delivery/`)) return serveHtml(res);
  return sendText(res, 404, 'not handled: ' + pathname);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`生产数据候选验证服务 http://127.0.0.1:${port}${appBase}/delivery/tickets/0e25751b-0f74-4dee-ab37-b9ce727b37b9`);
});
