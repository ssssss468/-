const fs = require('node:fs');
const path = require('node:path');
const dir = __dirname;
for (const name of fs.readdirSync(path.join(dir, 'issues'))) {
  if (!name.endsWith('.md')) continue;
  const file = path.join(dir, 'issues', name);
  let body = fs.readFileSync(file, 'utf8');
  body = body.replace('Execution: not-started', 'Execution: implemented-isolated-verified-production-write-unverified');
  body += '\n## Execution evidence\n\n2026-12-16已开发，服务读取/真实保存回归、实际React SSR与七项浏览器DOM通过，证据见verification.md及results。生产权限拒绝、多账号和业务保存未本轮实测。复合验收项仅部分覆盖时保持未勾选。\n';
  fs.writeFileSync(file, body);
}
const spec = path.join(dir, 'spec.md');
fs.writeFileSync(spec, fs.readFileSync(spec, 'utf8').replace('Execution: specified-not-implemented', 'Execution: implemented-isolated-verified'));
