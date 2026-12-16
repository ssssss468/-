const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const env=Object.fromEntries(fs.readFileSync('D:/workbuddy数据/艾服务开发/aiservice-src/.env.local','utf8').split(/\r?\n/).filter(line=>/^[A-Z_0-9]+=/.test(line)).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1).trim().replace(/^["']|["']$/g,'')];}));
async function api(path,body,token){
 const r=await fetch('https://open.feishu.cn/open-apis/'+path,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 return r.json();
}
(async()=>{
 const app_id=env.DELIVERY_BOT_APP_ID||env.LARK_APP_ID,app_secret=env.DELIVERY_BOT_APP_SECRET||env.LARK_APP_SECRET;
 assert(app_id&&app_secret,'未找到当前机器人本地凭证');
 const token=await api('auth/v3/tenant_access_token/internal',{app_id,app_secret});
 assert.equal(token.code,0,'机器人鉴权失败');
 const row=JSON.parse(fs.readFileSync(__dirname+'/group-outbox.json','utf8')).data[0];
 const job=JSON.parse(row.param_value);
 const uuid='debug-assist-dispatch-'+crypto.createHash('sha256').update(row.param_key+':'+job.dispatch.requestId).digest('hex').slice(0,32);
 const card={config:{wide_screen_mode:true},header:{template:'blue',title:{tag:'plain_text',content:'交付工单：协助调试服务商派单'}},elements:[{tag:'div',text:{tag:'plain_text',content:'工单号：SC-202612-063\n深圳时间广场招商蛇口总部办公项目智能化工程 交付服务\n请填写协助调试服务商。提交后回填工单，并通知所选人员查看执行工单。'}},{tag:'action',actions:[{tag:'button',type:'primary',text:{tag:'plain_text',content:'填写协助调试服务商'},url:'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/debugging-assist/'+job.ticketId+'/'+job.dispatch.requestId}]}]};
 const result=await api('im/v1/messages?receive_id_type=chat_id',{receive_id:'oc_85611d96e77ec3739739fa503cdfa6ae',msg_type:'interactive',content:JSON.stringify(card),uuid},token.tenant_access_token);
 const evidence={at:new Date().toISOString(),appId:app_id,uuidLength:uuid.length,result};
 fs.writeFileSync(__dirname+'/bot-probe.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
