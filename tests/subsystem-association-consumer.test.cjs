const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const test=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const root=process.env.SUBSYSTEM_SOURCE_ROOT||path.resolve(__dirname,'..');
const cache=new Map();
function load(relative){
 const file=path.resolve(root,relative);
 if(cache.has(file))return cache.get(file).exports;
 const mod=new Module(file,module);
 mod.paths=Module._nodeModulePaths(path.dirname(file));
 const original=mod.require.bind(mod);
 mod.require=name=>{
  if(name.startsWith('@shared/'))return load('shared/'+name.slice(8)+'.ts');
  if(name.startsWith('.')){
   const local=path.resolve(path.dirname(file),name);
   if(fs.existsSync(local+'.ts'))return load(path.relative(root,local+'.ts'));
  }
  return original(name);
 };
 cache.set(file,mod);
 mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{
  target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,experimentalDecorators:true,
 }}).outputText,file);
 return mod.exports;
}
const {formalPhotoCategories,subsystemPhotoRules,saveSubsystemAssociationSchema}=load('shared/delivery-source/subsystem-association.ts');
const {deliveryFieldValuesSchema}=load('shared/delivery-source/delivery-fields.ts');
const legacy='10000000-0000-4000-8000-000000000001';
function formal(tags){
 const c=formalPhotoCategories(tags);
 return {id:'base:recTest',source:'base',productType:tags.join('、'),...c};
}
test('正式引用有明确来源，旧UUID可读，裸rec或任意字符串不能伪装关联',()=>{
 assert.equal(deliveryFieldValuesSchema.safeParse({subsystemIds:[legacy,'base:recTest']}).success,true);
 for(const id of ['recTest','not-an-id','base:other','base:rec../escape'])
  assert.equal(deliveryFieldValuesSchema.safeParse({subsystemIds:[id]}).success,false,id);
 assert.equal(saveSubsystemAssociationSchema.safeParse({revision:0,subsystemIds:[]}).success,false);
 assert.equal(saveSubsystemAssociationSchema.safeParse({revision:0,subsystemIds:['base:recTest','base:recTest']}).success,false);
 assert.equal(saveSubsystemAssociationSchema.safeParse({revision:0,subsystemIds:['base:recTest'],projectId:'forged'}).success,false);
});
test('出入口与车位引导并存时必须同时收集通道、服务器及引导屏影像',()=>{
 const result=subsystemPhotoRules(formal(['出入口','车位引导']));
 assert.deepEqual(result.errors,[]);
 const rules=new Map(result.rules.map(r=>[r.key,r]));
 assert.equal(rules.get('deviceSide').min,4);
 assert.equal(rules.get('deviceSide').required,true);
 assert.equal(rules.get('guideScreen').min,2);
 assert.equal(rules.get('guideScreen').required,true);
 assert.equal(rules.get('server').required,true);
 assert.equal(result.rules.filter(r=>r.key==='overview').length,1);
});
test('出入口与门禁并存时门禁设备要求不被首个分类吞掉',()=>{
 const result=subsystemPhotoRules(formal(['出入口','人行门禁']));
 assert.deepEqual(result.errors,[]);
 assert.ok(result.rules.some(r=>r.key==='pedestrianGate'&&r.required));
 assert.ok(result.rules.some(r=>r.key==='faceMachine'&&r.required));
 assert.ok(result.rules.some(r=>r.key==='runningVideo'&&r.required));
});
test('未明确支持的正式标签不可按名称或默认出入口冒充已就绪',()=>{
 for(const tags of [[],['城市停车'],['出入口','充电'],['其他']]){
  const subsystem={...formal(tags),productType:'停车收费系统ACMS'};
  const result=subsystemPhotoRules(subsystem);
  assert.ok(result.errors.length>0,JSON.stringify(tags));
 }
});
test('历史引导与路边记录维持原来的照片要求和对象标识',()=>{
 const guidance=subsystemPhotoRules({source:'legacy',productType:'车位引导'});
 const roadside=subsystemPhotoRules({source:'legacy',productType:'路边停车'});
 assert.ok(guidance.rules.some(r=>r.key==='guideScreen'));
 assert.ok(!guidance.rules.some(r=>r.key==='deviceSide'));
 assert.ok(roadside.rules.some(r=>r.key==='magneticDetector'));
 assert.equal(deliveryFieldValuesSchema.parse({subsystemIds:[legacy]}).subsystemIds[0],legacy);
});
test('历史对象已不存在时必须保留可阻止执行的档案缺失错误',()=>{
 const missing={id:legacy,source:'legacy',productType:'',missingFields:['历史子系统档案已不存在']};
 assert.ok(subsystemPhotoRules(missing).errors.includes('历史子系统档案已不存在'));
});
