const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const cli = 'C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const base = ['--app-id', 'app_17jva2s4uvj', '--as', 'user'];
const run = args => JSON.parse(execFileSync(cli, ['apps', ...args, ...base], {
  encoding: 'utf8',
  windowsHide: true,
}));
const filename = path.join(__dirname, 'release.json');

if (process.argv[2] === 'create') {
  const latest = run(['+release-list']).data.releases.find(release => release.status === 'finished');
  if (!latest) throw new Error('No finished production release found');
  const before = run(['+release-get', '--release-id', latest.release_id]).data;
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', windowsHide: true }).trim();
  execFileSync('git', ['merge-base', '--is-ancestor', before.commit_id, commit], { windowsHide: true });
  const diff = execFileSync('git', ['diff', '--stat', before.commit_id, commit], {
    encoding: 'utf8',
    windowsHide: true,
  });
  fs.writeFileSync(path.join(__dirname, 'release-comparison.md'),
    `# 发布差异核对\n\n线上${before.release_id} @${before.commit_id}。\n\n拟发布${commit}，包含全部线上祖先及已验证增量。\n\n\`\`\`\n${diff}\`\`\`\n`);
  const result = run([
    '+release-create',
    '--branch', 'sprint/default',
    '--apply-reason', '手机管理员全部工单与编辑，补齐飞书原生请求角色缺失时的平台核查、失败关闭和普通成员隔离回归',
  ]);
  fs.writeFileSync(filename, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} else {
  const saved = JSON.parse(fs.readFileSync(filename, 'utf8'));
  const result = run(['+release-get', '--release-id', saved.data.release_id]);
  fs.writeFileSync(filename, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result.data, null, 2));
}
