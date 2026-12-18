// 节点状态机口径校验：对照基线 §4.7 C1 / §4.8.1 泳道4，检查 shared/delivery-source/node-states.ts 的定义自洽且与口径一致。
// 运行：node scripts/check-node-states.cjs
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
const cache=new Map();
function shared(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);m.require=id=>id.startsWith('.')?shared(path.resolve(path.dirname(file),id)+'.ts'):req(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const S=shared(root+'/shared/delivery-source/node-states.ts');

// 1. 流程图 8 状态与基线一致，另含前置状态「待关联项目」
assert.deepEqual([...S.DELIVERY_FLOWCHART_STATES],['pending_subsystem','pending_debug_approval','pending_dispatch','pending_construction','pending_debugging','pending_customer_acceptance','pending_internal_acceptance','pending_acceptance','completed']);
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_project,'待关联项目');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_subsystem,'待关联子系统');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_dispatch,'待派单');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_construction,'待施工');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_debugging,'待调试');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_customer_acceptance,'待客户验收');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_internal_acceptance,'待内部验收');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.pending_acceptance,'待验收');
assert.equal(S.DELIVERY_FLOW_STATE_LABELS.completed,'已完成');

// 2. 三条任务状态机按工单推进顺序排列，状态标签全项目唯一
assert.deepEqual([...S.DELIVERY_TASK_NODES],['construction','debugging','acceptance']);
const labels=Object.values(S.DELIVERY_NODE_STATE_LABELS).flatMap(o=>Object.values(o));
assert.equal(new Set(labels).size,labels.length,'节点状态标签重复');
const flowEntries=Object.entries(S.DELIVERY_FLOW_STATE_LABELS);
for(const [node,o] of Object.entries(S.DELIVERY_NODE_STATE_LABELS))for(const [key,label] of Object.entries(o)){
 const same=flowEntries.filter(([k,v])=>v===label);
 // 与流程图同名的标签，状态键必须一致（零迁移：同名即同键）
 for(const [k] of same)assert.equal(k,key,'标签「'+label+'」在 '+node+' 与流程图中的状态键不一致');
}

// 3. 每条状态机的正向下行顺序与基线一致，打回路径回到重做状态
const happy={
 construction:['pending_dispatch','pending_construction','in_review','pending_customer_acceptance','done'],
 debugging:['pending_subsystem','pending_debug_approval','pending_debugging','in_progress','pending_customer_acceptance','pending_internal_acceptance','done'],
 acceptance:['pending_acceptance','in_progress','done'],
};
for(const node of S.DELIVERY_TASK_NODES){
 const states=Object.keys(S.DELIVERY_NODE_STATE_LABELS[node]);
 assert.deepEqual(states,happy[node],node+' 状态顺序与基线不一致');
 const T=S.DELIVERY_NODE_TRANSITIONS[node];
 // 每条流转的 from/to 都是该节点的已声明状态
 for(const t of T){assert(states.includes(t.from),node+' 流转起点未声明 '+t.from);assert(states.includes(t.to),node+' 流转终点未声明 '+t.to);}
 // 每个非终态至少有一条离开的流转
 for(const s of states)if(s!=='done')assert(T.some(t=>t.from===s&&t.to!==s),node+' 状态无出口 '+s);
 // 终态无出口
 assert(!T.some(t=>t.from==='done'),node+' 终态不应有出口');
 assert.equal(S.DELIVERY_NODE_DONE_STATE[node],'done');
 assert(S.DELIVERY_NODE_SKIP_WHEN[node].length>0,node+' 缺少整条跳过条件');
}
assert.deepEqual(S.DELIVERY_NODE_REWORK_STATE,{construction:'pending_construction',debugging:'pending_debugging',acceptance:'pending_acceptance'});

// 4. 暂存 / 提交 / 审核通过 / 审核打回 四类动作
const saveNodes={construction:['pending_construction'],debugging:['pending_debugging','in_progress'],acceptance:['in_progress']};
for(const [node,states] of Object.entries(saveNodes))for(const s of states){assert(S.canTransition(node,s,'save'),node+' '+s+' 应可暂存');const t=S.DELIVERY_NODE_TRANSITIONS[node].find(x=>x.from===s&&x.action==='save');assert.equal(t.to,s,'暂存不得改变状态');}
assert(S.canTransition('construction','pending_construction','submit'));
assert(S.canTransition('debugging','in_progress','customer_receipt'));
assert(!S.canTransition('construction','in_review','save'),'审核中不可暂存');
for(const [node,review] of [['construction','in_review'],['debugging','pending_internal_acceptance']]){
 assert(S.canTransition(node,review,'approve'),node+' 审核中应可通过');
 assert(S.canTransition(node,review,'reject'),node+' 审核中应可打回');
 const reject=S.DELIVERY_NODE_TRANSITIONS[node].find(t=>t.from===review&&t.action==='reject');
 assert.equal(reject.to,S.DELIVERY_NODE_REWORK_STATE[node],node+' 打回应回到重做状态');
 const approve=S.DELIVERY_NODE_TRANSITIONS[node].find(t=>t.from===review&&t.action==='approve');
 assert.equal(approve.to,node==='construction'?'pending_customer_acceptance':'done',node+' 审核通过后应进入对应下一阶段');
 assert(!S.canTransition(node,review,'submit'),'审核中不可重复提交');
}
// 验收节点没有审核环节
for(const a of ['submit','approve','reject'])assert(!S.DELIVERY_NODE_TRANSITIONS.acceptance.some(t=>t.action===a),'验收节点不应有审核动作 '+a);
// 调试节点：需要客户评价时必经客户验收
assert(S.canTransition('debugging','in_progress','customer_receipt'));
assert(S.canTransition('debugging','pending_customer_acceptance','customer_rate'));
assert(!S.canTransition('debugging','in_progress','submit'),'调试不得绕过客户评价');
assert(S.canTransition('construction','pending_customer_acceptance','customer_rate'));
assert(!S.canTransition('construction','pending_customer_acceptance','save'));

// 5. 查询函数与存储提示
assert(S.isNodeDone('construction','done'));assert(!S.isNodeDone('construction','in_review'));
assert(S.isNodeInReview('construction','in_review'));assert(S.isNodeInReview('debugging','pending_internal_acceptance'));assert(!S.isNodeInReview('debugging','pending_debugging'));assert(!S.isNodeInReview('acceptance','in_progress'));
assert.equal(S.DELIVERY_NODE_STORED_STATUS_HINT.construction.pending_dispatch,'pending_dispatch');
assert.equal(S.DELIVERY_NODE_STORED_STATUS_HINT.construction.in_review,undefined,'有歧义的映射不得写入提示表');

console.log('PASS: node state vocabulary matches baseline (8 flow states, 3 task state machines, save/submit/approve/reject, rework paths, skip conditions)');
