const http = require('node:http');
const fs = require('node:fs');
http.createServer((request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(fs.readFileSync(__dirname + '/preview.html'));
}).listen(5297, '127.0.0.1', () => console.log('Preview ready on 5297'));
