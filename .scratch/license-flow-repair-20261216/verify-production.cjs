const fs=require('node:fs'),assert=require('node:assert/strict');
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj',host=new URL(base).hostname;
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8')).filter(c=>{const d=(c.domain||host).replace(/^\./,'');return host===d||host.endsWith('.'+d)});
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??'','content-type':'application/json'};
async function request(path,data){const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),redirect:'manual',signal:AbortSignal.timeout(25000)});assert(r.status>=200&&r.status<300,path+' HTTP '+r.status);const body=await r.json(); console.log(JSON.stringify({path,status:r.status,keys:Object.keys(body),dataKeys:body.data&&typeof body.data==="object"?Object.keys(body.data):[]})); return {status:r.status,body};}
(async()=>{
 const prefix='/api/delivery-migrated/software-licenses/';const out={at:new Date().toISOString(),mode:'authenticated read-only and preflight, no business writes',checks:[]};
 const config=await request(prefix+'configuration');out.checks.push({name:'configuration',status:config.status,writesEnabled:config.body.writesEnabled,approvalTypes:config.body.approvalTypes});
 for(const type of [0,1,2,3]){const r=await request(prefix+'approval-fields?apply_type='+type);assert(Array.isArray(r.body.fields));out.checks.push({name:'approval-fields',type,status:r.status,approvalName:r.body.approvalName,fields:r.body.fields.length});}
 const options=await request(prefix+'options',{});assert.equal(new Set(options.body.data.software_type.map(x=>x.id)).size,options.body.data.software_type.length);out.checks.push({name:'options',status:options.status,softwareCount:options.body.data.software_type.length,companySource:options.body.data.service_company_source});
 const list=await request(prefix+'list',{page:1,page_size:5});out.checks.push({name:'list',status:list.status,total:list.body.data.total});
 for(const kind of ['user','department']){const r=await request(prefix+'approval-directory',{kind,query:kind==='user'?'苏柳方':'研发'});out.checks.push({name:'directory',kind,status:r.status,items:r.body.items?.length??0,keys:Object.keys(r.body)});}
 const pre=await request(prefix+'approval-preflight',{apply_type:0});assert(pre.body.missing.length>0);out.checks.push({name:'preflight',status:pre.status,missing:pre.body.missing,errors:pre.body.errors});
 const html=await fetch(base+'/delivery/licenses',{headers,signal:AbortSignal.timeout(25000)}).then(r=>r.text());const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(m=>m[1]).filter(s=>s.includes('/client/assets/')&&!s.includes('polyfills'));
 const assets=[];for(const src of scripts){const r=await fetch(new URL(src,base),{headers,signal:AbortSignal.timeout(25000)});assert.equal(r.status,200);assets.push(await r.text());}
 const js=assets.join('\n');out.bundle={scripts,manualCompany:js.includes('请填写服务单位真实名称'),authorization:js.includes('办理授权'),dynamicFields:js.includes('approval-fields'),resubmit:js.includes('修改后重提'),approvalResultEndpoint:js.includes('authorization-result')};
 assert(out.bundle.authorization&&out.bundle.dynamicFields&&out.bundle.resubmit&&out.bundle.approvalResultEndpoint,'published bundle missing new workflow');
 fs.writeFileSync(__dirname+'/production-verification.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1});


