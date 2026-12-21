require('reflect-metadata');
const test=require('node:test'),assert=require('node:assert/strict');
const {ProjectDirectoryIndexService,countProjectAreas}=require('../dist/server/modules/service-center/project-directory-index.service.js');
const {ServiceCenterService}=require('../dist/server/modules/service-center/service-center.service.js');
const {ServiceCenterController}=require('../dist/server/modules/service-center/service-center.controller.js');
const {projectGridSourceId}=require('../dist/shared/project-directory.js');
const row=(record_id,fields)=>({record_id,fields});
const grid=(id,source,town='桂城街道')=>({id,name:id,values:{网格编号:'BASE-'+source,省:'广东省',市:'佛山市','区／县':'南海区',所属镇街:town},labels:{}});
const area=(...path)=>'area:'+JSON.stringify(path);

test('PG网格通过既有BASE编号解析原关联，新建PG网格不猜测Base记录',()=>{
 assert.equal(projectGridSourceId(grid('uuid-one','recOne')),'recOne');
 assert.equal(projectGridSourceId({...grid('uuid-two','recTwo'),values:{网格编号:'GRID-002'}}),undefined);
 assert.equal(projectGridSourceId(grid('recOriginal','recIgnored')),'recOriginal');
});
test('全量项目数按项目去重汇总，多网格同省不重复，空/停用网格不丢失总数',()=>{
 const counts=countProjectAreas([row('p1',{所属服务网格:['recOne','recTwo']}),row('p2',{所属服务网格:['recOne']}),row('p3',{}),row('p4',{所属服务网格:['recDisabled']})],
  [grid('uuid-one','recOne'),grid('uuid-two','recTwo','里水镇'),grid('uuid-empty','recEmpty')]);
 assert.equal(counts.total,4);assert.equal(counts.outsideGridTree,2);
 assert.equal(counts.byNode[area('广东省')],2);
 assert.equal(counts.byNode[area('广东省','佛山市','南海区','桂城街道')],2);
 assert.equal(counts.byNode['grid:uuid-two'],1);
 assert.equal(counts.byNode['grid:uuid-empty'],0);
});
test('统计读取完整500条之后的分页，并将演示环境条件下推',async()=>{
 const calls=[];
 const base={search:async(...args)=>{calls.push(args);return args[3]
  ?{items:[row('p501',{所属服务网格:['recOne']})],has_more:false}
  :{items:Array.from({length:500},(_,i)=>row('p'+i,{所属服务网格:['recOne']})),has_more:true,page_token:'next'};}};
 const service=new ProjectDirectoryIndexService(base,{listGrids:async()=>({items:[grid('uuid-one','recOne')]})});
 const result=await service.areaCounts(true);
 assert.equal(result.total,501);assert.equal(result.byNode['grid:uuid-one'],501);
 assert.equal(calls.length,2);assert.equal(calls[0][4],500);
 assert.deepEqual(calls[0][2].conditions[0].value,['true']);
 assert.deepEqual(calls[0][1],['所属服务网格','演示数据']);
});
test('分页缺失、重复游标或重复记录时拒绝统计，不返回局部数字',async()=>{
 for(const mode of ['missing','cursor','record']){
  const base={search:async(_k,_f,_filter,cursor)=> mode==='missing'?{items:[],has_more:true}
   :{items:[row(mode==='record'?'same':cursor||'first',{})],has_more:mode==='cursor'||!cursor,page_token:'next'}};
  await assert.rejects(new ProjectDirectoryIndexService(base,{listGrids:async()=>({items:[]})}).areaCounts(),/不完整|分页重复/);
 }
});
test('合同号匹配遍历全部关系分页，按环境查询且保留同号的所有项目关系',async()=>{
 const calls=[];
 const index=new ProjectDirectoryIndexService({search:async(...args)=>{calls.push(args);return args[3]
  ?{items:[row('recRelationB',{合同号:'2610-0088'})],has_more:false}
  :{items:[row('recRelationA',{合同号:'2610-0088'})],has_more:true,page_token:'next'};}},undefined);
 assert.deepEqual(await index.contractRelations(' 2610-0088 ',false),['recRelationA','recRelationB']);
 assert.deepEqual(calls[0][2].conditions,[{field_name:'合同号',operator:'is',value:['2610-0088']},{field_name:'演示数据',operator:'is',value:['false']}]);
 assert.equal(calls.length,2);
});
test('合同匹配与名称地址做OR，区域城市等筛选继续做AND，保留原生分页',async()=>{
 let captured;
 const base={search:async(...args)=>{captured=args;return {items:[row('recMatched',{项目名称:'商场'})],has_more:true,page_token:'page2',total:2};}};
 const service=new ServiceCenterService(base,undefined,undefined,undefined,undefined,{contractRelations:async()=>['recRelationA','recRelationB']});
 service.decorate=async(_key,rows)=>rows.map(r=>({id:r.record_id,name:r.fields.项目名称,values:r.fields,labels:{}}));
 const result=await service.list('projects',{search:'2610-0088',city:'佛山市',gridIds:'recOne',pageSize:1,cursor:'page1'});
 const filter=captured[2];
 assert.ok(filter.conditions.some(c=>c.field_name==='市'&&c.value[0]==='佛山市'));
 assert.equal(filter.conjunction,'and');
 assert.deepEqual(filter.children.at(-1).conditions.map(c=>c.field_name),['项目名称','详细地址','项目合同关联']);
 assert.deepEqual(filter.children.at(-1).conditions.at(-1).value,['recRelationA','recRelationB']);
 assert.equal(captured[3],'page1');assert.equal(captured[4],1);
 assert.equal(result.total,2);assert.equal(result.nextCursor,'page2');
});
test('未命中合同仍可查名称地址；没有Base关联的新网格选中后返回空，不放宽为全部',async()=>{
 let filter;
 const service=new ServiceCenterService({search:async(_k,_f,f)=>{filter=f;return {items:[],has_more:false};}},undefined,undefined,undefined,undefined,{contractRelations:async()=>[]});
 await service.list('projects',{search:'医院'});
 assert.deepEqual(filter.children[0].conditions.map(c=>c.field_name),['项目名称','详细地址']);
 service.base.search=async()=>assert.fail('无来源网格不应请求全部项目');
 assert.deepEqual(await service.list('projects',{gridIds:''}),{items:[],total:0,hasMore:false});
});
test('区域统计入口同时要求项目和网格读权限，无权限时不调用统计',()=>{
 const controller=new ServiceCenterController({projectAreaCounts:demo=>({demo})});
 for(const roles of [[],['aiservice_projects_read'],['aiservice_grids_read']])
  assert.throws(()=>controller.projectAreaCounts({userContext:{userId:'user',roles}},{}),/权限/);
 assert.deepEqual(controller.projectAreaCounts({userContext:{userId:'user',roles:['aiservice_projects_read','aiservice_grids_read']}},{demo:true}),{demo:true});
});
