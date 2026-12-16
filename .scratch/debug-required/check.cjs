const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const directory=__dirname,results=[];
function run(name,args){
  return new Promise(resolve=>{
    const child=spawn(process.execPath,args,{cwd:path.resolve(directory,'../..'),env:{...process.env,NODE_ENV:'production',NODE_OPTIONS:'--max-old-space-size=8192'}});
    let output='';
    child.stdout.on('data',chunk=>{output+=chunk;});
    child.stderr.on('data',chunk=>{output+=chunk;});
    child.on('error',error=>{output+=error.message;});
    child.on('close',code=>{
      const result={name,code,passed:code===0};
      fs.writeFileSync(path.join(directory,name+'.log'),output);
      results.push(result);
      console.log(JSON.stringify(result));
      if(code)console.log(output.slice(-7500));
      resolve(result);
    });
  });
}
(async()=>{
  const initial=await Promise.allSettled([
    run('type-client',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']),
    run('type-server',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']),
    run('lint',['node_modules/oxlint/bin/oxlint','.', '--quiet']),
    run('build-server',['node_modules/@nestjs/cli/bin/nest.js','build']),
  ]);
  if(initial.some(result=>result.status!=='fulfilled'||!result.value.passed))throw Error('工程检查失败');
  const tests=await Promise.allSettled([
    run('service-tests',['--test','tests/erp-contract-source.test.cjs','tests/erp-contract-pagination.test.cjs',
      'tests/h5-contract-source.test.cjs','tests/debug-required-source.test.cjs','tests/debugging-transfer.test.cjs',
      'tests/delivery-task-routing.test.cjs','tests/delivery-project-association.test.cjs','tests/provider-grid-fallback.test.cjs',
      'tests/subsystem-association-backend.test.cjs','client/ui-tests/debug-required.test.cjs']),
    run('service-execution',['scripts/check-debugging-inspection-service.cjs']),
    run('service-checkout',['.scratch/debugging-global-checkout/service-review-regression.cjs']),
    run('task-actions',['scripts/check-task-actions.cjs']),
    run('node-interactions',['scripts/check-debugging-node-interactions.cjs']),
    run('needed-tasks',['scripts/check-needed-mobile-tasks.cjs']),
    run('source-gate',['scripts/check-subsystem-source.cjs']),
  ]);
  fs.writeFileSync(path.join(directory,'checks.json'),JSON.stringify({at:new Date().toISOString(),results},null,2));
  if(tests.some(result=>result.status!=='fulfilled'||!result.value.passed))throw Error('功能回归失败');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
