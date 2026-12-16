const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const directory = path.join(__dirname, 'browser');
http.createServer((request, response) => {
  const pathname = new URL(request.url, 'http://127.0.0.1:5198').pathname;
  const name = pathname === '/app.js' ? 'app.js' : pathname === '/styles.css' ? 'styles.css' : 'index.html';
  response.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript; charset=utf-8' : name.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
  response.end(fs.readFileSync(path.join(directory, name)));
}).listen(5198, '127.0.0.1', () => {
  fs.writeFileSync(path.join(__dirname, 'browser-server.pid'), String(process.pid));
  console.log('Read-only fixture at http://127.0.0.1:5198, pid ' + process.pid);
});
