const http = require('node:http');
const fs = require('node:fs');

http.createServer((request, response) => {
  const asset = request.url === '/app.js' ? 'app.js' : request.url === '/app.css' ? 'app.css' : null;
  response.setHeader('content-type', asset ? (asset.endsWith('.js') ? 'text/javascript' : 'text/css') : 'text/html; charset=utf-8');
  response.end(asset
    ? fs.readFileSync(__dirname + '/search-select-preview/' + asset)
    : '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
}).listen(5308, '127.0.0.1', () => console.log('Search select preview ready on 5308'));
