// 审核通知失败策略校验：未绑定飞书身份立即终止、其余失败有限重试、日志文案正确。
// 运行：node scripts/check-review-notice-policy.cjs
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
function loadTs(file){file=path.resolve(file);const m=new Module(file,module);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);m.require=id=>id.startsWith('.')?loadTs(path.resolve(path.dirname(file),id)+'.ts'):req(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const P=loadTs(root+'/server/modules/delivery/legacy/modules/ticket/review-notice-policy.ts');
const NOW=Date.UTC(2026,11,15,8,0,0);

// 1. 未绑定飞书身份：首次失败即终止，不再进入待发送队列
for(const msg of ['施工服务商未绑定飞书身份','施工服务商飞书身份未匹配']){
 const d=P.decideReviewNoticeFailure({attempts:0},new P.ReviewNoticeUnboundError(msg),NOW);
 assert.equal(d.state,'failed');assert.equal(d.terminal,'unbound_identity');assert.equal(d.attempts,1);assert.equal(d.next,0);assert.equal(d.error,msg);
 const log=P.reviewNoticeLog({...d,ticketNo:'SC-001'},'施工');
 assert.match(log,/^施工审核通知已终止，不再重试：/);assert.match(log,/绑定飞书身份后人工补发/);assert.match(log,/SC-001/);assert(!log.includes('保留重试'));
}

// 2. 其他失败：指数退避重试，退避不超过 1 小时
let job={attempts:0};
const backoffs=[];
for(let i=1;i<P.REVIEW_NOTICE_MAX_ATTEMPTS;i++){
 const d=P.decideReviewNoticeFailure(job,new Error('飞书机器人请求失败'),NOW);
 assert.equal(d.state,'pending');assert.equal(d.terminal,null);assert.equal(d.attempts,i);
 backoffs.push(d.next-NOW);job=d;
 const log=P.reviewNoticeLog({...job},'调试');
 assert.match(log,/^调试审核通知失败，保留重试：飞书机器人请求失败$/);
}
assert.equal(backoffs[0],60000,'首次失败后 1 分钟重试');
assert.equal(backoffs[1],120000);
// 上限 7 次：第 7 次失败即终止，队列中最长退避为第 6 次后的 30s*2^6=32 分钟，且任何退避不超过 1 小时封顶
assert.equal(backoffs.length,P.REVIEW_NOTICE_MAX_ATTEMPTS-1);
assert.equal(Math.max(...backoffs),1920000);assert(Math.max(...backoffs)<=3600000);

// 3. 达到重试上限后终止
const d=P.decideReviewNoticeFailure({attempts:P.REVIEW_NOTICE_MAX_ATTEMPTS-1},new Error('timeout'),NOW);
assert.equal(d.state,'failed');assert.equal(d.terminal,'max_attempts');assert.equal(d.attempts,P.REVIEW_NOTICE_MAX_ATTEMPTS);assert.equal(d.next,0);
assert.match(P.reviewNoticeLog({...d},'施工'),/^施工审核通知已终止：重试 7 次仍失败——timeout$/);

// 4. 终止态不会被再次判定为重试；非 Error 的失败也有默认文案
assert.equal(P.decideReviewNoticeFailure({attempts:0},'boom',NOW).error,'通知失败');
assert.equal(P.reviewNoticeLog({state:'sent'},'调试'),'调试审核通知已发送');
assert(!P.isUnboundIdentityError(new Error('施工服务商未绑定飞书身份')),'普通错误不得被误判为未绑定');

// 5. 两个通知服务都已接入策略，且不再保留旧的无限重试写法
const base=root+'/server/modules/delivery/legacy/modules/ticket/';
for(const f of ['construction-review-notifications.service.ts','debugging-review-notifications.service.ts']){
 const s=fs.readFileSync(base+f,'utf8');
 assert(s.includes('decideReviewNoticeFailure(job,e)'),f+' 未接入失败策略');
 assert(s.includes("reviewNoticeLog(job,"),f+' 未使用统一日志文案');
 assert(!/job\.attempts\+\+/.test(s),f+' 仍保留旧的无限重试写法');
 assert(!/throw Error\('[施工调]+服务商(未绑定飞书身份|飞书身份未匹配)'\)/.test(s),f+' 未绑定身份未使用可识别错误');
 assert.equal((s.match(/new ReviewNoticeUnboundError\(/g)||[]).length,2,f+' 未绑定/未匹配两处都应抛出可识别错误');
}
console.log('PASS: unbound identity stops immediately; other failures retry with bounded backoff (max '+P.REVIEW_NOTICE_MAX_ATTEMPTS+'); both review notice services use the policy');
