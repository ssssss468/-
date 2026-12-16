const fs=require('fs'),{spawnSync}=require('child_process');
const folder='.scratch/subsystem-create-history/private/production-preview';
const plan=JSON.parse(fs.readFileSync(folder+'/plan.json','utf8'));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
(async()=>{for(;;){const j=JSON.parse(fs.readFileSync(folder+'/journal.json','utf8'));if(j.summary.written===plan.summary.ready)break;await wait(30000);}
for(const args of [['.scratch/subsystem-create-design/production-final-verification.cjs'],['scripts/subsystem-history.cjs','apply','--env=D:/workbuddy数据/艾服务开发/aiservice-src/.env.local','--plan='+folder+'/after-plan.json','--journal='+folder+'/after-journal.json','--session=C:/Users/AZP-G0568/.pw-browser/aiservice-session.json']]){const r=spawnSync(process.execPath,args,{encoding:'utf8',windowsHide:true});console.log(r.stdout);if(r.status!==0)throw Error(r.stderr||'Final verification failed');}
console.log('FULL_POST_VERIFICATION_AND_ZERO_CHANGE_REAPPLY_PASSED');})().catch(e=>{console.error(e.message);process.exitCode=1;});
