const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const label = process.argv[2] || 'integrated';
const folder = path.resolve('.scratch/release-readiness/results', label);
fs.mkdirSync(folder, {recursive:true});
const commands = [
  ['server-types', ['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']],
  ['client-types', ['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']],
  ['global-oxlint', ['node_modules/oxlint/bin/oxlint','.','--quiet']],
  ['global-stylelint', ['node_modules/stylelint/bin/stylelint.mjs','client/src/**/*.css','--quiet']],
  ['formal-subsystem-source', ['scripts/check-subsystem-source.cjs']],
  ['server-build', ['node_modules/@nestjs/cli/bin/nest.js','build']],
  ['client-build', ['node_modules/vite/bin/vite.js','build','--config','vite.config.ts']],
  ['customer-types', ['node_modules/typescript/bin/tsc','-p','customer-h5/tsconfig.json','--noEmit']],
  ['customer-build', ['node_modules/vite/bin/vite.js','build','customer-h5','--base=./','--outDir','build']],
];
let next = 0;
const results = [];
async function worker() {
  while(next < commands.length) {
    const [name,args] = commands[next++];
    await new Promise(resolve => {
      const output = fs.createWriteStream(path.join(folder,name+'.log'));
      const child = spawn(process.execPath,args,{stdio:['ignore','pipe','pipe']});
      child.stdout.pipe(output);
      child.stderr.pipe(output);
      const timer = setTimeout(() => child.kill(), 240000);
      child.on('exit',code=>{
        clearTimeout(timer);
        output.end();
        results.push({name,code,passed:code===0});
        console.log((code === 0 ? 'PASS ' : 'FAIL ')+name);
        resolve();
      });
    });
  }
}
Promise.all([worker(),worker(),worker()]).then(()=>{
  fs.writeFileSync(path.join(folder,'quality.json'),JSON.stringify({at:new Date().toISOString(),results},null,2));
  process.exitCode=results.every(r=>r.passed)?0:1;
});
