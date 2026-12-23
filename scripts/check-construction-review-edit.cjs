const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const tables = Object.fromEntries(['ticket', 'ticketExecRecord', 'ticketLog', 'sysParam'].map(name => [
  name, new Proxy({table:name},{get:(target,key)=>key==='table'?name:{table:name,key}}),
]));
const decorator = () => () => {};
class BusinessError extends Error {}
class ConflictError extends BusinessError { getStatus() { return 409; } }
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = new Module(file,module);
  cache.set(file,loaded);
  loaded.paths = Module._nodeModulePaths(root);
  const native = loaded.require.bind(loaded);
  loaded.require = name => {
    if (name==='@nestjs/common') return {Optional:decorator,Inject:decorator,Injectable:decorator,BadRequestException:BusinessError,ForbiddenException:BusinessError,ConflictException:ConflictError,NotFoundException:BusinessError};
    if (name==='@lark-apaas/fullstack-nestjs-core') return {};
    if (name==='drizzle-orm') return {
      and:(...parts)=>({kind:'and',parts}),eq:(column,value)=>({kind:'eq',column,value}),
      inArray:(column,values)=>({kind:'in',column,values}),sql:(strings,...values)=>({kind:'sql',strings,values}),
    };
    if (name.endsWith('/database/schema')) return tables;
    if (name==='@shared/delivery-source/api.interface') return load(root+'/shared/delivery-source/construction-execution.ts');
    if (name.startsWith('@shared/')) return load(root+'/shared/'+name.slice(8)+'.ts');
    if (name.startsWith('.')) return file.includes(path.sep+'shared'+path.sep)
      ? load(path.resolve(path.dirname(file),name)+'.ts') : {};
    return native(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true}}).outputText,file);
  return loaded.exports;
}
const source = load(root+'/shared/delivery-source/construction-execution.ts');
const fieldsSource = load(root+'/shared/delivery-source/delivery-fields.ts');
const {ConstructionExecutionService} = load(root+'/server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts');
const submittedAt = '2026-12-16T08:10:13.154Z';
const actor = 'reviewer';
const workerId = '11111111-1111-4111-8111-111111111111';
const debuggerId = '22222222-2222-4222-8222-222222222222';
function fixture(options={}) {
  const state=source.constructionStateSchema.parse({
    submittedAt,
    review:{result:'pending'},
    submissions:[{submittedAt,sourceUrl:'https://example.invalid/isolated',budget:[],draft:source.constructionDraftSchema.parse({}),review:{result:'pending'}}],
  });
  const row={id:'isolated-review',ticketType:'delivery',ticketNo:'SC-ISOLATED',title:'隔离施工审核',currentNode:'construction',status:'pending_internal_acceptance',deliveryRevision:3,updatedAt:new Date(),handlerStaffId:workerId,deliveryFields:fieldsSource.deliveryFieldValuesSchema.parse({constructionStaffId:workerId,debugStaffId:debuggerId}),constructionExecution:state};
  const data={ticket:[row],ticketExecRecord:[],ticketLog:[],sysParam:[]};
  const effects={reviewEnqueues:[],acceptancePlans:0,acceptanceEnqueues:0,acceptanceNotifies:0,writes:0,casConflict:false,rowReads:0};
  const matches=(record,condition)=>{
    if (!condition) return true;
    if (condition.kind==='and') return condition.parts.every(part=>matches(record,part));
    if (condition.kind==='eq') return record[condition.column.key]===condition.value;
    if (condition.kind==='in') return condition.values.includes(record[condition.column.key]);
    if (condition.kind==='sql') return (record.deliveryRevision??0)===condition.values.at(-1);
    throw Error('unexpected condition');
  };
  const db={
    select:selection=>({from:table=>{
      let condition;
      const query={
        where:next=>{condition=next;return query;},
        limit:async count=>data[table.table].filter(record=>matches(record,condition)).slice(0,count).map(record=>Object.fromEntries(Object.entries(selection).map(([name,column])=>[name,record[column.key]]))),
      };
      return query;
    }}),
    update:table=>({set:patch=>({where:condition=>({returning:async()=>{
      if(effects.casConflict)return [];
      const records=data[table.table].filter(record=>matches(record,condition));
      records.forEach(record=>Object.assign(record,structuredClone(patch)));
      effects.writes+=records.length;
      return records.map(record=>({id:record.id}));
    }})})}),
    transaction:async action=>{
      const previous=structuredClone(row);
      const enqueues=effects.reviewEnqueues.length;
      try{return await action(db);}catch(error){Object.keys(row).forEach(key=>delete row[key]);Object.assign(row,previous);effects.reviewEnqueues.length=enqueues;throw error;}
    },
  };
  const service=new ConstructionExecutionService(db,{
    getTicketOrThrow:async()=>{
      effects.rowReads++;
      options.onRead?.(effects.rowReads,row);
      return structuredClone(row);
    },
    writeLog:async(id,action,content,user)=>data.ticketLog.push({id:String(data.ticketLog.length),ticketId:id,action,content,user}),
  },{
    get:async()=>({debugMode:options.debugMode??'onsite',source:{acceptanceRequirement:options.acceptance??'offline_customer'},values:row.deliveryFields}),
  },{},{
    plan:async()=>{effects.acceptancePlans++;return {userId:'acceptor',staffId:'acceptor',requirement:options.acceptance??'offline_customer'};},
    enqueue:async()=>{effects.acceptanceEnqueues++;},
    notify:async()=>{effects.acceptanceNotifies++;},
  },{parse:async()=>({items:[]})},{
    requireReviewer:async user=>{if(user!==actor)throw new BusinessError('仅施工审核群成员可审核');},
    enqueue:async(database,original,kind,reason)=>effects.reviewEnqueues.push({kind,reason,handlerStaffId:original.handlerStaffId}),
    flush:async()=>{},
  });
  const review=(approve,reason='',revision=row.deliveryRevision,user=actor)=>service.review(row.id,{approve,reason,revision},user);
  const info=()=>service.reviewInfo(row.id,actor);
  return {row,data,effects,service,review,info};
}
let checks=0;
async function check(name,action) {await action();checks++;console.log('PASS '+name);}
(async()=>{
  await check('initial approval awaits customer evaluation and same request remains editable and idempotent',async()=>{
    const test=fixture();
    const first=await test.review(true);
    assert.equal(test.row.currentNode,'construction');
    assert.equal(first.canReview,true);
    assert.equal(first.canChangeResult,true);
    assert.equal(first.reviewMode,'amend');
    assert.equal(first.execution.state.reviewHistory.length,1);
    const revision=test.row.deliveryRevision;
    await test.review(true);
    assert.equal(test.row.deliveryRevision,revision);
    assert.equal(test.row.constructionExecution.reviewHistory.length,1);
  });
  await check('approved to rejected restores construction worker, sends rejection once, and can amend back',async()=>{
    const test=fixture();
    await test.review(true);
    await test.review(false,'资料需补正');
    assert.equal(test.row.currentNode,'construction');
    assert.equal(test.row.status,'in_progress');
    assert.equal(test.row.handlerStaffId,workerId);
    assert.equal(test.row.constructionExecution.completedAt,null);
    assert.equal(test.row.constructionExecution.submittedAt,null);
    assert.equal(test.effects.reviewEnqueues.length,1);
    assert.equal(test.row.constructionExecution.reviewHistory[1].previous.result,'approved');
    await test.review(false,'资料需补正');
    assert.equal(test.effects.reviewEnqueues.length,1);
    await test.review(true,'核对原提交资料后通过');
    assert.equal(test.row.currentNode,'construction');
    assert.equal(test.row.constructionExecution.submittedAt,submittedAt);
    assert.equal(test.row.constructionExecution.submissions.length,1);
    assert.equal(test.row.constructionExecution.submissions[0].review.result,'approved');
    assert.equal(test.row.constructionExecution.reviewHistory.length,3);
  });
  await check('same conclusion reason correction preserves downstream state and acceptance effects',async()=>{
    const test=fixture({debugMode:'none',acceptance:'offline_customer'});
    await test.review(true);
    await test.service.confirmCustomer(test.row.id,test.row.constructionExecution.customerToken,{qualityRating:5,serviceRating:5,efficiencyRating:5});
    assert.equal(test.effects.acceptancePlans,1);
    const after={node:test.row.currentNode,status:test.row.status,handler:test.row.handlerStaffId,completedAt:test.row.constructionExecution.completedAt};
    await test.review(true,'补充审核说明');
    assert.deepEqual({node:test.row.currentNode,status:test.row.status,handler:test.row.handlerStaffId,completedAt:test.row.constructionExecution.completedAt},after);
    assert.equal(test.effects.acceptancePlans,1);
    assert.equal(test.effects.acceptanceEnqueues,1);
    assert.equal(test.effects.acceptanceNotifies,1);
  });
  for(const kind of ['execution','subsystem','acceptance','customer','acceptanceJob'])await check(kind+' downstream progress blocks opposite result while preserving reason correction',async()=>{
    const test=fixture();
    await test.review(true);
    if(kind==='execution')test.data.ticketExecRecord.push({id:'downstream',ticketId:test.row.id,deliveryNode:'debugging'});
    if(kind==='subsystem')test.data.ticketLog.push({id:'subsystem',ticketId:test.row.id,action:'subsystem_association'});
    if(kind==='acceptance')test.row.deliveryFields.acceptanceFiles=[{name:'验收附件',url:'https://example.invalid/file',filePath:'acceptance/isolated'}];
    if(kind==='customer')test.row.constructionExecution.customerReceivedAt='2026-12-16T09:00:00Z';
    if(kind==='acceptanceJob')test.data.sysParam.push({paramKey:'delivery-acceptance-task:'+test.row.id,paramValue:JSON.stringify({requirement:'offline_customer',userId:'acceptor',staffId:null,name:'隔离验收人',state:'pending',card:'pending',attempts:0,note:'验收已填写'})});
    const current=await test.info();
    assert.equal(current.canReview,true);
    assert.equal(current.canChangeResult,false);
    assert(current.reviewBlockReason);
    const revision=test.row.deliveryRevision;
    await assert.rejects(test.review(false,'更正'),/只能|已办理|已实际/);
    assert.equal(test.row.deliveryRevision,revision);
    await test.review(true,'原结论补充说明');
    assert.equal(test.row.constructionExecution.reviewHistory.at(-1).next.reason,'原结论补充说明');
  });
  await check('rejected draft changes cannot be silently promoted as a submitted version',async()=>{
    const test=fixture();
    await test.review(false,'原资料不通过');
    test.row.constructionExecution.draft.progressNote='整改中的新草稿';
    await assert.rejects(test.review(true),/整改资料/);
    await test.review(false,'补充整改要求');
    assert.equal(test.row.constructionExecution.draft.progressNote,'整改中的新草稿');
  });
  await check('legacy approved record without submission history still works and preserves prior evidence',async()=>{
    const test=fixture();
    test.row.constructionExecution.submissions=[];
    test.row.constructionExecution.review={result:'approved',reason:'旧意见',reviewer:'old-reviewer',at:'2026-12-15T08:00:00Z'};
    test.row.currentNode='debugging';
    await test.review(true,'新说明');
    assert.equal(test.row.constructionExecution.reviewHistory[0].previous.reason,'旧意见');
    assert.equal(test.row.constructionExecution.reviewHistory[0].next.reviewer,actor);
  });
  await check('legacy rejected with missing snapshot only permits reason edits',async()=>{
    const test=fixture();
    test.row.constructionExecution.submissions=[];
    test.row.constructionExecution.submittedAt=null;
    test.row.constructionExecution.review={result:'rejected',reason:'旧原因',reviewer:actor,at:submittedAt};
    test.row.status='in_progress';
    await assert.rejects(test.review(true),/快照/);
    await test.review(false,'更正旧原因');
    assert.equal(test.row.status,'in_progress');
  });
  await check('approved no-acceptance branch still awaits customer evaluation and may be returned before customer submission',async()=>{
    const test=fixture({debugMode:'none',acceptance:'none'});
    await test.review(true);
    assert.equal(test.row.status,'pending_customer_acceptance');
    await test.review(false,'原施工影像需核实');
    assert.equal(test.row.status,'in_progress');
    assert.equal(test.row.closedAt,null);
  });
  await check('review group authority, stale version, atomic CAS conflict and empty rejection remain enforced',async()=>{
    const test=fixture();
    await assert.rejects(test.review(true,'',3,'stranger'),/审核群/);
    await assert.rejects(test.review(true,'',2),/刷新/);
    await assert.rejects(test.review(false,''),/不通过原因/);
    test.effects.casConflict=true;
    await assert.rejects(test.review(true),/刷新/);
    assert.equal(test.row.constructionExecution.review.result,'pending');
    assert.equal(test.row.constructionExecution.reviewHistory.length,0);
  });
  for(const status of ['cancelled','closed'])await check('mixed reviewInfo revisions cannot revive '+status+' order',async()=>{
    const test=fixture({onRead:(count,row)=>{
      if(count===2){row.deliveryRevision=4;row.status=status;}
    }});
    await assert.rejects(test.review(true,'',4),error=>error.getStatus?.()===409);
    assert.equal(test.row.status,status);
    assert.equal(test.row.deliveryRevision,4);
    assert.equal(test.effects.writes,0);
    assert.equal(test.effects.reviewEnqueues.length,0);
    assert.equal(test.effects.acceptanceEnqueues,0);
    assert.equal(test.row.constructionExecution.reviewHistory.length,0);
  });
  await check('final write read also rejects a changed lifecycle even if a legacy writer left revision unchanged',async()=>{
    const test=fixture({onRead:(count,row)=>{if(count===3)row.status='cancelled';}});
    await assert.rejects(test.review(true),error=>error.getStatus?.()===409);
    assert.equal(test.row.status,'cancelled');
    assert.equal(test.effects.writes,0);
    assert.equal(test.row.constructionExecution.reviewHistory.length,0);
  });
  await check('replaying the exact old HTTP revision payload returns 409 repeatedly without effects',async()=>{
    const test=fixture();
    const payload={revision:test.row.deliveryRevision,approve:true,reason:''};
    await test.service.review(test.row.id,payload,actor);
    const before={row:structuredClone(test.row),writes:test.effects.writes,logs:test.data.ticketLog.length,enqueues:test.effects.reviewEnqueues.length,acceptanceNotifies:test.effects.acceptanceNotifies};
    for(let retry=0;retry<2;retry++)await assert.rejects(test.service.review(test.row.id,payload,actor),error=>error.getStatus?.()===409);
    assert.deepEqual(test.row,before.row);
    assert.equal(test.effects.writes,before.writes);
    assert.equal(test.data.ticketLog.length,before.logs);
    assert.equal(test.effects.reviewEnqueues.length,before.enqueues);
    assert.equal(test.effects.acceptanceNotifies,before.acceptanceNotifies);
  });
  const pendingJob={requirement:'offline_customer',userId:'acceptor',staffId:null,name:'隔离验收人',state:'pending',card:'pending',attempts:0,note:''};
  const invalidJobs=[
    ['invalid JSON','{'],
    ['empty object',JSON.stringify({})],
    ['array',JSON.stringify([])],
    ['null',JSON.stringify(null)],
    ['unknown state',JSON.stringify({...pendingJob,state:'unknown'})],
    ['null note',JSON.stringify({...pendingJob,note:null})],
    ['missing assignment shape',JSON.stringify({state:'pending',note:''})],
    ['invalid submission time',JSON.stringify({...pendingJob,submittedAt:'not-a-date'})],
    ['invalid submitted files',JSON.stringify({...pendingJob,submittedFiles:{}})],
  ];
  for(const [name,paramValue] of invalidJobs)await check('semantically unverified acceptance '+name+' fails closed but permits same-result explanation',async()=>{
    const test=fixture();
    await test.review(true);
    test.data.sysParam.push({paramKey:'delivery-acceptance-task:'+test.row.id,paramValue});
    const info=await test.info();
    assert.equal(info.canChangeResult,false);
    assert.match(info.reviewBlockReason,/无法核验/);
    const revision=test.row.deliveryRevision,writes=test.effects.writes;
    await assert.rejects(test.review(false,'更正为不通过'),/无法核验/);
    assert.equal(test.row.deliveryRevision,revision);
    assert.equal(test.effects.writes,writes);
    assert.equal(test.effects.reviewEnqueues.length,0);
    await test.review(true,'保留原结论，补充核验说明');
    assert.equal(test.row.currentNode,'construction');
    assert.equal(test.row.constructionExecution.reviewHistory.at(-1).next.reason,'保留原结论，补充核验说明');
  });
  for(const [name,patch] of [
    ['complete',{state:'complete'}],
    ['submitted timestamp',{submittedAt:'2026-12-16T09:00:00Z'}],
    ['submitted files despite pending state',{submittedFiles:[{name:'验收文件',url:'https://example.invalid/file',filePath:'acceptance/isolated'}]}],
  ])await check('acceptance '+name+' is actual progress and cannot be reversed',async()=>{
    const test=fixture();
    await test.review(true);
    test.data.sysParam.push({paramKey:'delivery-acceptance-task:'+test.row.id,paramValue:JSON.stringify({...pendingJob,...patch})});
    const info=await test.info();
    assert.equal(info.canChangeResult,false);
    assert.match(info.reviewBlockReason,/已办理/);
    const revision=test.row.deliveryRevision,writes=test.effects.writes;
    await assert.rejects(test.review(false,'撤销通过'),/已办理/);
    assert.equal(test.row.deliveryRevision,revision);
    assert.equal(test.effects.writes,writes);
  });
  await check('valid untouched acceptance assignment is not mistaken for completed work',async()=>{
    const test=fixture();
    await test.review(true);
    test.data.sysParam.push({paramKey:'delivery-acceptance-task:'+test.row.id,paramValue:JSON.stringify({...pendingJob,submittedFiles:[]})});
    assert.equal((await test.info()).canChangeResult,true);
    await test.review(false,'重新核查原提交资料');
    assert.equal(test.row.currentNode,'construction');
  });
  console.log('PASS construction review editable behavior '+checks+' cases');
})().catch(error=>{console.error(error);process.exitCode=1;});
