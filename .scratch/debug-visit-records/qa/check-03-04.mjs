import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
const dest=path.resolve('.scratch/debug-visit-records/results');
const results=[];
async function run(name,script,...args){
 const fd=fs.openSync(path.join(dest,'03-04-'+name+'.txt'),'w');
 const child=spawn(process.execPath,[script,...args],{windowsHide:true,stdio:['ignore',fd,fd],env:{...process.env,NODE_ENV:'production'}});
 const code=await new Promise(resolve=>child.once('exit',resolve));fs.closeSync(fd);results.push({name,code});console.log(name,code);
}
await Promise.allSettled([
 run('client-types','node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json'),run('server-types','node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json'),run('oxlint','node_modules/oxlint/bin/oxlint','.', '--quiet'),run('stylelint','node_modules/stylelint/bin/stylelint.mjs','client/src/**/*.css','--quiet'),
 run('service','--test','tests/debug-visit-records.test.cjs'),...['debugging-inspection-service','debugging-node-interactions','amap-checkin','task-actions','subsystem-source'].map(n=>run(n,'scripts/check-'+n+'.cjs'))
]);
await run('nest','node_modules/@nestjs/cli/bin/nest.js','build');
await run('vite','node_modules/vite/bin/vite.js','build','--config','vite.config.ts');
fs.writeFileSync(path.join(dest,'03-04-checks.json'),JSON.stringify(results,null,2));process.exitCode=results.some(r=>r.code!==0)?1:0;
