// Local Windows entry; preserves the platform-provided environment and identity.
// The production build and platform-controlled bootstrap are unchanged.
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ path: '.env', quiet: true });
if (process.env.SUDA_WEBUSER) {
  try { JSON.parse(process.env.SUDA_WEBUSER); }
  catch { const decoded = process.env.SUDA_WEBUSER.replace(/\\"/g, '"'); JSON.parse(decoded); process.env.SUDA_WEBUSER = decoded; }
}
process.env.NODE_ENV = 'development';
process.env.MIAODA_LOCAL_DEV = '1';
fs.mkdirSync('logs', { recursive: true });
const children = [];
for (const [name, entry, args] of [
  ['server', 'node_modules/@nestjs/cli/bin/nest.js', ['start', '--watch']],
  ['client', 'node_modules/vite/bin/vite.js', ['--config', 'vite.config.ts']],
]) {
  const output = fs.openSync(`logs/${name}-local.log`, 'a');
  const child = spawn(process.execPath, [entry, ...args], { env: process.env, stdio: ['ignore', output, output] });
  children.push(child);
  child.on('exit', (code) => { process.stdout.write(`${name} exited ${code}\n`); });
}
process.stdout.write('艾服务 local dev: http://localhost:8097/app/app_17jva2s4uvj\n');
process.on('SIGINT', () => { children.forEach((child) => child.kill()); process.exit(0); });
