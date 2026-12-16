const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function run(name, args) {
  return new Promise(resolve => {
    const file = fs.createWriteStream(path.join(__dirname, name + '.log'));
    const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, NODE_ENV: 'production' }, windowsHide: true });
    child.stdout.pipe(file); child.stderr.pipe(file);
    child.on('error', error => { file.end(String(error)); resolve({ name, exitCode: -1 }); });
    child.on('close', exitCode => { file.end(); resolve({ name, exitCode }); });
  });
}
async function main() {
  const server = await run('build-server', ['node_modules/@nestjs/cli/bin/nest.js', 'build']);
  if (server.exitCode !== 0) throw Error('Server build failed, inspect build-server.log');
  const tests = [
    'debug-draft-preparation.test.cjs', 'subsystem-create.test.cjs', 'subsystem-create-repository.test.cjs', 'subsystem-history.test.cjs',
    'subsystem-number-display.test.cjs', 'software-system-debug-template.test.cjs',
    'subsystem-catalog.test.cjs', 'project-resources.test.cjs',
    'subsystem-association-backend.test.cjs', 'subsystem-association-consumer.test.cjs',
    'review-subsystem-guard.test.cjs', 'debug-visit-records.test.cjs',
    'debug-approval-readiness.test.cjs', 'debug-approval-readiness-integration.test.cjs',
    'delivery-task-routing.test.cjs', 'license-parkcode-backfill.test.cjs', 'license-parkcode-approval-sync.test.cjs',
  ];
  const settled = await Promise.allSettled([
    run('regression', ['--test', ...tests.map(test => 'tests/' + test)]),
    run('type-client', ['node_modules/typescript-native/bin/tsc', '--noEmit', '--project', 'tsconfig.app.json']),
    run('type-server', ['node_modules/typescript-native/bin/tsc', '--noEmit', '--project', 'tsconfig.node.json']),
    run('lint', ['node_modules/oxlint/bin/oxlint', '.', '--quiet']),
    run('build-client', ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.config.ts']),
    run('source-gate', ['scripts/check-subsystem-source.cjs']),
    run('task-actions', ['scripts/check-task-actions.cjs']),
    run('debugging-nodes', ['scripts/check-debugging-node-interactions.cjs']),
  ]);
  const results = [server, ...settled.map(result => result.status === 'fulfilled' ? result.value : { error: String(result.reason), exitCode: -1 })];
  fs.writeFileSync(path.join(__dirname, 'checks.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => result.exitCode !== 0)) process.exitCode = 1;
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
