const fs = require('node:fs'), http = require('node:http');
http.createServer((req, res) => {
  const asset = req.url === '/app.js' ? 'app.js' : req.url === '/app.css' ? 'app.css' : '';
  res.setHeader('content-type', asset ? asset.endsWith('.js') ? 'text/javascript' : 'text/css' : 'text/html; charset=utf-8');
  res.end(asset ? fs.readFileSync(__dirname + '/preview/' + asset)
    : '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script type="module" src="/app.js"></script>');
}).listen(5224, '127.0.0.1', () => console.log('ready 5224'));
