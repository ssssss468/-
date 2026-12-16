const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const base=['--app-id','app_17jva2s4uvj','--as','user'];
const run=args=>JSON.parse(execFileSync(cli,['apps',...args,...base],{encoding:'utf8'}));
const filename=path.join(__dirname,'release.json');
if(process.argv[2]==='create'){
 const list=run(['+release-list']);
 const latest=list.data.releases.find(r=>r.status==='finished');
 const before=run(['+release-get','--release-id',latest.release_id]);
 const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 execFileSync('git',['merge-base','--is-ancestor',before.data.commit_id,commit]);
 const diff=execFileSync('git',['diff','--stat',before.data.commit_id,commit],{encoding:'utf8'});
 fs.writeFileSync(path.join(__dirname,'release-comparison.md'),`# 发布差异核对\n\n线上${before.data.release_id} @${before.data.commit_id}。\n\n拟发布${commit}，包含全部线上祖先及已验证增量。\n\n\`\`\`\n${diff}\`\`\`\n`);
 const result=run(['+release-create','--branch','sprint/default','--apply-reason','PC派单迁工单信息、轨迹共用H5施工调试验收；SC-063真实暂存重开、附件上传下载及苏柳方协助通知回执通过，保留最新跨天暂存和两段派单']);
 fs.writeFileSync(filename,JSON.stringify(result,null,2));
 console.log(JSON.stringify(result,null,2));
}else{
 const saved=JSON.parse(fs.readFileSync(filename,'utf8'));
 const result=run(['+release-get','--release-id',saved.data.release_id]);
 fs.writeFileSync(filename,JSON.stringify(result,null,2));
 console.log(JSON.stringify(result.data,null,2));
}
