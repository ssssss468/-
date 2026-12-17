const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const hbs = require('hbs');
const app = express();
const root = path.resolve(__dirname, '../..');
const base = '/app/app_17m3k7g91jy';
app.use(express.json());
app.use('/assets', express.static(path.join(root, 'dist/client/assets')));
app.get(base + '/api/employee-auth/session', (req, res) => res.json({ enabled: true, authenticated: false }));
app.post(base + '/api/employee-auth/send', (req, res) => res.json({ retryAfterSeconds: 60, message: '隔离验证码请求成功，未发送短信' }));
app.post(base + '/api/employee-auth/login', (req, res) => res.status(401).json({ message: '隔离测试验证码有误' }));
app.get('*', (req, res) => {
  const html = fs.readFileSync(path.join(root, 'dist/client/client/index.html'), 'utf8');
  res.type('html').send(hbs.compile(html)({
    appId: 'app_17m3k7g91jy', basename: base, appName: '艾服务',
    __platform__: JSON.stringify({ appId: 'app_17m3k7g91jy', basename: base, employeePortal: true, userId: '' }),
  }));
});
app.listen(5189, '127.0.0.1', () => console.log('Isolated UI harness listening on 5189, no production requests or SMS'));
