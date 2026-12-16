const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const directory = path.join(__dirname, 'results');
fs.mkdirSync(directory, {recursive: true});
const results = [];
async function run(name, args) {
  const output = fs.openSync(path.join(directory, name + '.txt'), 'w');
  const child = spawn(process.execPath, args, {windowsHide: true, env: {...process.env, NODE_ENV: 'production'}, stdio: ['ignore', output, output]});
  const code = await new Promise((resolve, reject) => {child.once('exit', resolve); child.once('error', reject);});
  fs.closeSync(output);
  results.push({name, code});
  console.log(name, code);
  return code;
}
(async () => {
  if (await run('nest', ['node_modules/@nestjs/cli/bin/nest.js', 'build'])) throw Error('Server build failed');
  const checks = await Promise.allSettled([
    run('client-types', ['node_modules/typescript-native/bin/tsc', '--noEmit', '--project', 'tsconfig.app.json']),
    run('server-types', ['node_modules/typescript-native/bin/tsc', '--noEmit', '--project', 'tsconfig.node.json']),
    run('lint', ['node_modules/oxlint/bin/oxlint', '.', '--quiet']),
    run('transfer-and-roles', ['--test', 'tests/debugging-transfer.test.cjs', 'tests/provider-fields-transfer.test.cjs', 'tests/delivery-task-routing.test.cjs']),
    run('briefing-source', ['scripts/check-briefing-files.cjs']),
    run('subsystem-source', ['scripts/check-subsystem-source.cjs']),
  ]);
  if (checks.some(result => result.status === 'rejected')) throw Error('Validation process failed');
  await run('vite', ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.config.ts']);
  fs.writeFileSync(path.join(directory, 'checks.json'), JSON.stringify(results, null, 2));
  process.exitCode = results.some(result => result.code !== 0) ? 1 : 0;
})().catch(error => {fs.writeFileSync(path.join(directory, 'checks.json'), JSON.stringify(results, null, 2));console.error(error.message);process.exitCode = 1;});
