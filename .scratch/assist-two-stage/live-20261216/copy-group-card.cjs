const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const env=Object.fromEntries(fs.readFileSync('D:/workbuddy数据/艾服务开发/aiservice-src/.env.local','utf8').split(/\r?\n/).filter(line=>/^[A-Z_0-9]+=/.test(line)).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1).trim().replace(/^["']|["']$/g,'')];}));
async function api(path,body,token){
 const response=await fetch('https://open.feishu.cn/open-apis/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});
 const result=await response.json();
 if(result.code!==0)throw Error(JSON.stringify({path,code:result.code,msg:result.msg,error:result.error}));
 return result;
}
(async()=>{
 const job=JSON.parse(JSON.parse(fs.readFileSync(__dirname+'/group-outbox.json','utf8')).data[0].param_value);
 assert.equal(job.state,'sent');assert(job.messageId);
 const token=await api('auth/v3/tenant_access_token/internal',{app_id:env.DELIVERY_BOT_APP_ID||env.LARK_APP_ID,app_secret:env.DELIVERY_BOT_APP_SECRET||env.LARK_APP_SECRET});
 const members=await api('im/v1/chats/oc_85611d96e77ec3739739fa503cdfa6ae/members?member_id_type=user_id&page_size=100',undefined,token.tenant_access_token);
 const matches=members.data.items.filter(p=>p.name==='苏柳方');
 assert.equal(matches.length,1,'群内苏柳方未唯一匹配');
 const receiver=matches[0].member_id;
 const uuid='assistcopy-'+crypto.createHash('sha256').update(job.messageId+':'+receiver).digest('hex').slice(0,32);
 assert(uuid.length<=50);
 const result=await api('im/v1/messages/'+job.messageId+'/forward?receive_id_type=user_id',{receive_id:receiver,uuid},token.tenant_access_token);
 const evidence={at:new Date().toISOString(),recipient:'苏柳方',receiver,sourceMessageId:job.messageId,messageId:result.data.message_id,chatId:result.data.chat_id,kind:'用户授权的群派单个人副本'};
 assert(evidence.messageId);
 fs.writeFileSync(__dirname+'/group-personal-copy.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence,null,2));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
