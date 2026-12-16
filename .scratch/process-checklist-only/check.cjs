const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const results=[];
function run(name,args){return new Promise(resolve=>{
  const child=spawn(process.execPath,args,{cwd:path.resolve(__dirname,'../..'),env:{...process.env,NODE_ENV:'production',NODE_OPTIONS:'--max-old-space-size=8192'}});
  let text='';child.stdout.on('data',data=>text+=data);child.stderr.on('data',data=>text+=data);
  child.on('error',error=>text+=error.message);child.on('close',code=>{
    const result={name,code,passed:code===0};results.push(result);
    fs.writeFileSync(path.join(__dirname,name+'.log'),text);console.log(JSON.stringify(result));
    if(code)console.log(text.slice(-5000));resolve(result);
  });
});}
(async()=>{
  await Promise.allSettled([
    run('type-client',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']),
    run('type-server',['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']),
    run('lint',['node_modules/oxlint/bin/oxlint','.', '--quiet']),
    run('build-server',['node_modules/@nestjs/cli/bin/nest.js','build']),
    run('build-client',['node_modules/vite/bin/vite.js','build','--config','vite.config.ts']),
    run('process-service',['.scratch/process-checklist-only/service-regression.cjs']),
    run('task-actions',['scripts/check-task-actions.cjs']),
    run('checklist-service',['scripts/check-construction-checklist-service.cjs']),
    run('checklist-ui',['scripts/check-construction-checklist.cjs']),
    run('source-gate',['scripts/check-subsystem-source.cjs']),
  ]);
  fs.writeFileSync(path.join(__dirname,'checks.json'),JSON.stringify({at:new Date().toISOString(),results},null,2));
  if(results.some(result=>!result.passed))throw Error('验收检查未全部通过');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
