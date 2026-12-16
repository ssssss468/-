const fs=require('node:fs');
const env=require('dotenv').parse(fs.readFileSync('D:/workbuddy数据/艾服务开发/aiservice-src/.env.local'));
(async()=>{
 const auth=await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({app_id:env.LARK_APP_ID,app_secret:env.LARK_APP_SECRET})}).then(r=>r.json());
 if(!auth.tenant_access_token)throw Error('App authentication failed');
 const r=await fetch('https://open.feishu.cn/open-apis/application/v6/scopes',{headers:{Authorization:`Bearer ${auth.tenant_access_token}`}});
 const b=await r.json();const scopes=b.data?.scopes??[];
 const out={at:new Date().toISOString(),status:r.status,code:b.code,scopes:scopes.filter(x=>x.scope_name?.startsWith('approval:'))};
 fs.writeFileSync(__dirname+'/production-scopes-recheck.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out,null,2));
 if(!scopes.some(x=>x.scope_name==='approval:instance'&&x.scope_type==='tenant'&&x.grant_status===1))process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1});
