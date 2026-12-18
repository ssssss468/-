// No npm install, build output, or writes outside the allowed worker files.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const run=promisify(execFile);
const html=fs.readFileSync(path.join(root,'client/public/mobile-delivery-home.html'),'utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(js);
console.log('PASS: actual H5 inline JavaScript syntax');
const commands=[
  ['client types',process.execPath,['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.app.json']],
  ['server types',process.execPath,['node_modules/typescript-native/bin/tsc','--noEmit','--project','tsconfig.node.json']],
  ['oxlint',process.execPath,['node_modules/oxlint/bin/oxlint','.','--quiet']],
  ['stylelint repository CSS',process.execPath,['node_modules/stylelint/bin/stylelint.mjs','client/src/**/*.css','--quiet']],
  ['AMap checkin regression',process.execPath,['scripts/check-amap-checkin.cjs']],
  ['subsystem source regression',process.execPath,['scripts/check-subsystem-source.cjs']],
  ['diff whitespace','git',['diff','--check']]
];
const selectedCommands=process.argv.includes('--inline-only')?[]:commands;
const results=await Promise.allSettled(selectedCommands.map(async([name,bin,args])=>{
  const {stdout,stderr}=await run(bin,args,{cwd:root,maxBuffer:2*1024*1024});
  return {name,stdout:stdout.trim(),stderr:stderr.trim()};
}));
for(let i=0;i<results.length;i++){
  const r=results[i];
  if(r.status==='fulfilled')console.log('PASS:',r.value.name,r.value.stdout,r.value.stderr);
  else{console.error('FAIL:',selectedCommands[i][0],r.reason.stdout||'',r.reason.stderr||'',r.reason.message);process.exitCode=1;}
}
const {default:stylelint}=await import(pathToFileURL(path.join(root,'node_modules/stylelint/lib/index.mjs')).href);
const css=html.match(/<style>([\s\S]*?)<\/style>/)[1];
const baseHtml=(await run('git',['show','HEAD:client/public/mobile-delivery-home.html'],{cwd:root})).stdout;
const baselineCss=baseHtml.match(/<style>([\s\S]*?)<\/style>/)[1];
const styles=await Promise.allSettled([css,baselineCss].map(code=>stylelint.lint({code,codeFilename:path.join(root,'client/public/worker-02-inline.css'),configFile:path.join(root,'.stylelintrc.js')})));
if(styles.some(r=>r.status==='rejected'))throw Error('inline CSS stylelint failed: '+styles.filter(r=>r.status==='rejected').map(r=>r.reason.message));
const [current,baseline]=styles.map(r=>r.value.results.flatMap(v=>v.warnings).map(w=>`${w.rule}: ${w.text}`));
const remaining=[...baseline];
const added=current.filter(w=>{const at=remaining.indexOf(w);if(at<0)return true;remaining.splice(at,1);return false;});
console.log(JSON.stringify({inlineCssWarnings:{baseline:baseline.length,current:current.length,added}},null,2));
if(added.length)process.exitCode=1;
