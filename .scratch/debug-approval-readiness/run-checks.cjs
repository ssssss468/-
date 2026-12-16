const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const results = [];
async function check(name, args) {
  const stream = fs.createWriteStream(path.join(__dirname, name+'.log'));
  const child = spawn(process.execPath,args,{cwd:root,windowsHide:true,env:process.env});
  child.stdout.pipe(stream);
  child.stderr.pipe(stream);
  const code=await new Promise(resolve=>{child.on('close',resolve);child.on('error',()=>resolve(-1));});
  stream.end();
  results.push({name,code,passed:code===0});
  console.log(name+': '+(code===0?'PASS':'FAIL '+code));
}
(async()=>{
  await Promise.all([
    check('readiness-service',['--test','tests/debug-approval-readiness.test.cjs']),
    check('type-client',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']),
    check('type-server',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']),
    check('lint',['node_modules/oxlint/bin/oxlint','.','--quiet']),
  ]);
  await check('build-server',['node_modules/@nestjs/cli/bin/nest.js','build']);
  await check('build-client',['node_modules/vite/bin/vite.js','build','--config','vite.config.ts']);
  await Promise.all([
    check('readiness-independent',['--test','tests/debug-approval-readiness-integration.test.cjs']),
    check('readiness-display',['--test','tests/debug-readiness-display.test.cjs']),
    check('approval-backfill-regression',['--test','tests/license-parkcode-backfill.test.cjs','tests/license-parkcode-approval-sync.test.cjs']),
    check('routing-association-regression',['--test','tests/delivery-task-routing.test.cjs','tests/subsystem-association-backend.test.cjs']),
    check('visit-regression',['--test','tests/debug-visit-records.test.cjs']),
    check('source-gate',['scripts/check-subsystem-source.cjs']),
    check('task-actions',['scripts/check-task-actions.cjs']),
  ]);
  fs.writeFileSync(path.join(__dirname,'checks.json'),JSON.stringify({at:new Date().toISOString(),results},null,2));
  process.exitCode=results.some(result=>!result.passed)?1:0;
})().catch(error=>{console.error(error);process.exitCode=1});
