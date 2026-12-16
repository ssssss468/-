const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
async function run(name,args) {
  const output = fs.createWriteStream(path.join(__dirname, 'results/final-' + name + '.log'));
  return new Promise(resolve => {
    const child = spawn(process.execPath,args,{cwd:root,env:{...process.env,NODE_ENV:'production'},windowsHide:true});
    child.stdout.pipe(output); child.stderr.pipe(output);
    child.on('error',error => {output.end(String(error));resolve({name,exitCode:-1});});
    child.on('close',exitCode => {output.end();resolve({name,exitCode});});
  });
}
(async()=>{
  const server = await run('nest',['node_modules/@nestjs/cli/bin/nest.js','build']);
  if(server.exitCode) throw Error('Nest build failed');
  const tests = [
    'mobile-work-summary','h5-contract-source','debug-draft-preparation','subsystem-create',
    'subsystem-create-repository','subsystem-history','subsystem-number-display',
    'software-system-debug-template','subsystem-catalog','project-resources',
    'subsystem-association-backend','subsystem-association-consumer','review-subsystem-guard',
    'debug-visit-records','debug-approval-readiness','debug-approval-readiness-integration',
    'delivery-task-routing','license-parkcode-backfill','license-parkcode-approval-sync',
  ];
  const commands = [
    ['tests',['--test',...tests.map(test=>'tests/'+test+'.test.cjs')]],
    ['client-type',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']],
    ['server-type',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']],
    ['oxlint',['node_modules/oxlint/bin/oxlint','.', '--quiet']],
    ['stylelint',['node_modules/stylelint/bin/stylelint.mjs','client/src/**/*.css','--quiet']],
    ['vite',['node_modules/vite/bin/vite.js','build','--config','vite.config.ts']],
    ['source',['scripts/check-subsystem-source.cjs']],
    ['actions',['scripts/check-task-actions.cjs']],
    ['debugging-nodes',['scripts/check-debugging-node-interactions.cjs']],
    ['construction-customer',['scripts/check-construction-customer-evaluation.cjs']],
    ['debugging-customer',['scripts/check-debugging-customer-page.cjs']],
  ];
  const settled=await Promise.allSettled(commands.map(([name,args])=>run(name,args)));
  const results=[server,...settled.map(r=>r.status==='fulfilled'?r.value:{exitCode:-1,error:String(r.reason)})];
  fs.writeFileSync(path.join(__dirname,'results/final-checks.json'),JSON.stringify({at:new Date().toISOString(),results},null,2));
  console.log(JSON.stringify(results,null,2));
  if(results.some(r=>r.exitCode!==0)) process.exitCode=1;
})().catch(error=>{console.error(error.message);process.exitCode=1;});
