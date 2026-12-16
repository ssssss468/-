const fs=require('fs'),assert=require('node:assert/strict'),{execFileSync}=require('child_process');
const cli='C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
(async()=>{
 const release=JSON.parse(execFileSync(cli,['apps','+release-get','--release-id','7719810613510573054','--app-id','app_17jva2s4uvj','--as','user'],{encoding:'utf8',windowsHide:true})).data;assert.equal(release.status,'finished');assert.deepEqual(release.error_logs,[]);assert.equal(release.commit_id,execFileSync('git',['rev-parse','cd940a5'],{encoding:'utf8'}).trim());
 const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value||''};
 const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated/provider-assignment/9f31c945-27e0-4de1-830e-d783c2b7fd72/project-lists?purpose=';
 const read=async purpose=>{const r=await fetch(base+purpose,{headers,signal:AbortSignal.timeout(40000)});assert.equal(r.status,200);return r.json()};
 const construction=await read('construction'),debugging=await read('debugging');assert.equal(construction.items.length,4);assert.equal(debugging.items.length,6);
 const source=JSON.parse(fs.readFileSync(__dirname+'/source-document.json','utf8')).data.document;const section=source.content.split('二、调试交底')[1];
 const expected=[...section.matchAll(/<cite doc-id="([^"]+)" file-type="file" title="([^"]+)"/g)].map(m=>({name:m[2],url:'https://akeparking.feishu.cn/file/'+m[1]+'?from=from_copylink'}));
 assert.deepEqual(debugging.items.map(({name,url})=>({name,url})),expected);assert(!debugging.items.some(f=>construction.items.some(c=>c.url===f.url)));
 const result={release,documentId:source.document_id,revision:source.revision_id,constructionCount:4,debuggingCount:6,allNamesAndLinksMatch:true,productionWrites:0};fs.writeFileSync(__dirname+'/debug-source-production.json',JSON.stringify(result,null,2));fs.writeFileSync(__dirname+'/debug-source-release.json',JSON.stringify({ok:true,data:release},null,2));console.log(JSON.stringify(result));
})().catch(e=>{console.error(e);process.exitCode=1});

