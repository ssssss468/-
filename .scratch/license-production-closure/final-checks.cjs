const fs = require('node:fs');
const path = require('node:path');
const {execFile, execFileSync} = require('node:child_process');
const directory = path.join(__dirname, 'results/checks');
fs.mkdirSync(directory, {recursive:true});
const results = [];
async function run(label, arguments_) {
  const started = Date.now();
  const result = await new Promise(resolve => execFile(process.execPath, arguments_, {
    cwd:process.cwd(), windowsHide:true, maxBuffer:32*1024*1024,
    env:{...process.env, NODE_ENV:'production'},
  }, (error, stdout, stderr) => resolve({code:error?.code ?? 0, output:stdout+'\n'+stderr})));
  fs.writeFileSync(path.join(directory, label+'.log'), result.output);
  results.push({label,code:result.code,durationMs:Date.now()-started});
  console.log(label+': '+(result.code===0?'PASS':'FAIL'));
  if (result.code!==0) console.log(result.output.slice(-3500));
}
async function main() {
  await Promise.allSettled([
    run('server-types',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']),
    run('client-types',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']),
  ]);
  for (const label of ['license-canonical-sources','license-approval-form','license-results','license-attachments-source','license-closure','license-inputs','license-approval-inputs','subsystem-source']) {
    await run(label,['scripts/check-'+label+'.cjs']);
  }
  await run('cloud-channel',['--test','tests/license-cloud-channel.test.cjs']);
  const files = execFileSync('git',['diff','--name-only','--','client/src','server','shared','scripts','tests'], {encoding:'utf8',windowsHide:true})
    .trim().split(/\r?\n/).filter(file=>/\.(?:ts|tsx|cjs)$/.test(file));
  files.push('server/modules/delivery/legacy/modules/subsystem/license-cloud-channel.service.ts','scripts/check-license-canonical-sources.cjs','tests/license-cloud-channel.test.cjs');
  await run('changed-lint',['node_modules/oxlint/bin/oxlint',...new Set(files)]);
  await run('server-build',['node_modules/@nestjs/cli/bin/nest.js','build']);
  await run('client-build',['node_modules/vite/bin/vite.js','build','--config','vite.config.ts']);
  const report = {at:new Date().toISOString(),results};
  fs.writeFileSync(path.join(__dirname,'results/final-checks.json'),JSON.stringify(report,null,2));
  if (results.some(result=>result.code!==0)) process.exitCode=1;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
