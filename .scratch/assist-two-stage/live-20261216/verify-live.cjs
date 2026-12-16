const fs=require('node:fs'),assert=require('node:assert/strict');
const before=JSON.parse(fs.readFileSync(__dirname+'/before.json','utf8'));
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
(async()=>{
 const response=await fetch('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/api/delivery-migrated/debugging/tickets/'+before.ticketId+'/assist-debug',{headers,signal:AbortSignal.timeout(30000)});
 assert.equal(response.status,200);
 const after=await response.json();
 assert.equal(after.assistDebugStaffId,before.recipient.id);
 assert.equal(after.debugStaffId,before.debugStaffId);
 const records=JSON.parse(fs.readFileSync(__dirname+'/after-outbox.json','utf8')).data;
 const group=JSON.parse(records.find(row=>row.param_key.endsWith(':assist-dispatch')).param_value);
 assert.equal(group.state,'completed');assert.equal(group.dispatch.assigneeName,'苏柳方');
 const personal=JSON.parse(records.find(row=>row.param_key.endsWith(':assist:'+after.revision)).param_value);
 assert.equal(personal.state,'sent');assert.equal(personal.staffId,before.recipient.id);assert(personal.messageId);
 const groupMessages=JSON.parse(fs.readFileSync(__dirname+'/group-message.json','utf8')).data.messages;
 const directMessages=JSON.parse(fs.readFileSync(__dirname+'/personal-messages.json','utf8')).data.messages;
 assert.equal(groupMessages.length,1);assert.equal(directMessages.length,2);
 assert.equal(groupMessages[0].chat_id,'oc_85611d96e77ec3739739fa503cdfa6ae');
 const copy=JSON.parse(fs.readFileSync(__dirname+'/group-personal-copy.json','utf8'));
 for(const message of directMessages){
  assert.equal(message.chat_id,copy.chatId);
  assert.equal(message.sender.id,'cli_a576adb79db8500b');
  assert.equal(message.deleted,false);
 }
 assert(directMessages.some(message=>message.message_id===personal.messageId));
 const result={at:new Date().toISOString(),ticketNo:before.ticketNo,recipient:after.assistDebugStaffName,revision:after.revision,primaryUnchanged:true,assignmentCompleted:true,group:{name:'艾服务｜施工调试服务商确认',state:'sent',messageId:group.messageId,userReadback:true},personalCopy:{state:'sent',messageId:copy.messageId,userReadback:true},personalNotification:{state:personal.state,messageId:personal.messageId,userReadback:true},sameUserAcceptance:true,independentRoleHandoffTested:false};
 fs.writeFileSync(__dirname+'/summary.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
