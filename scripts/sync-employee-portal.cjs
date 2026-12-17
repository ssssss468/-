const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.resolve(process.argv[2] || '');
const expected = 'C:/Users/AZP-G0568/.codex/worktrees/ais-employee-portal/aiservice-employee-portal-src';
if (target.replaceAll('\\', '/').toLowerCase() !== expected.toLowerCase())
  throw Error('Use the designated employee portal checkout');
if (!fs.existsSync(path.join(target, '.git'))) throw Error('Portal target must be a Git checkout');
fs.cpSync(path.join(root, 'employee-portal/server'), path.join(target, 'server'), { recursive: true });
fs.writeFileSync(path.join(target, 'EMPLOYEE-PORTAL.md'),
  '# 艾服务手机入口\n\n服务端由艾服务主仓库scripts/sync-employee-portal.cjs同步。页面使用主应用当前构建，通过受限只读接口加载，刷新时核对主应用版本。手机入口不复制业务数据库，API key仅存服务端环境变量。飞书内进入主应用，其他浏览器使用短信登录。\n');
console.log('Synced portal runtime. Main application frontend, data, environment and credentials were not copied.');
