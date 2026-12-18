require('reflect-metadata');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'../../..');const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,parent,...rest){if(name.startsWith('@shared/'))name=path.join(root,'shared',name.slice(8)+'.ts');return resolve.call(this,name,parent,...rest);};
Module._extensions['.ts']=function(m,file){m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,esModuleInterop:true}}).outputText,file);};
const {getTableName}=require('drizzle-orm'),{PgDialect}=require('drizzle-orm/pg-core');
const file=path.join(root,'server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.ts');const m=new Module(file,module);m.paths=Module._nodeModulePaths(root);const native=m.require.bind(m);
m.require=name=>name.endsWith('/database/schema')?require(path.join(root,'dist/server/modules/delivery/legacy/database/schema.js')):name.startsWith('.')?{}:native(name);
m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,experimentalDecorators:true,esModuleInterop:true}}).outputText,file);
const {AcceptanceExecutionService}=m.exports;
const {readDeliveryFieldValues,readContractDeliverySource}=require(path.join(root,'shared/delivery-source/delivery-fields.ts'));
const id='11111111-1111-4111-8111-111111111111',person='22222222-2222-4222-8222-222222222222';
const now=()=>new Date();
// In-memory transaction fixture; conditions are compiled from the actual Drizzle predicates.
function database(seed={}){
 const data={dly_ticket:[],dly_staff:[],dly_sys_param:[],dly_ticket_log:[],dly_ticket_exec_record:[],...seed};let sequence=0;
 const dialect=new PgDialect();
 const matches=(row,predicate)=>{
  if(!predicate)return true;const q=dialect.sqlToQuery(predicate);
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase());if(row[prop]!==q.params[+m[2]-1])return false;}
  for(const m of q.sql.matchAll(/"([a-z_]+)"\s+LIKE\s+\$(\d+)/g)){const prop=m[1].replace(/_([a-z])/g,(_,c)=>c.toUpperCase()),pattern=q.params[+m[2]-1];if(!row[prop]?.startsWith(pattern.replace(/%.*$/,'')))return false;}
  return true;
 };
 const db={data};
 db.select=(projection)=>({from:table=>{let predicate,limit=Infinity;const b={where:p=>(predicate=p,b),limit:n=>(limit=n,b),for:()=>b,orderBy:()=>b,then:(ok,no)=>Promise.resolve(data[getTableName(table)].filter(r=>matches(r,predicate)).slice(0,limit).map(r=>projection?Object.fromEntries(Object.entries(projection).map(([k,c])=>[k,r[c.name.replace(/_([a-z])/g,(_,x)=>x.toUpperCase())]])):structuredClone(r))).then(ok,no)};return b;}});
 db.insert=table=>({values:values=>{const run=()=>{const rows=Array.isArray(values)?values:[values];for(const r of rows){const name=getTableName(table);if(r.paramKey&&data[name].some(x=>x.paramKey===r.paramKey))continue;data[name].push({...structuredClone(r),id:r.id||'fixture-'+(++sequence)});}return [];};return{onConflictDoNothing:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}});
 db.update=table=>({set:patch=>({where:predicate=>{const run=()=>{const rows=data[getTableName(table)].filter(r=>matches(r,predicate));for(const row of rows)Object.assign(row,structuredClone(patch));return rows.map(r=>({id:r.id}));};return{returning:async()=>run(),then:(ok,no)=>Promise.resolve().then(run).then(ok,no)};}})});
 db.transaction=async fn=>{const backup=structuredClone(data);try{return await fn(db);}catch(e){for(const k of Object.keys(data))data[k]=backup[k];throw e;}};
 return db;
}
function fixture({need=false,mode='remote',requirement='online',status='pending_subsystem',node='debugging'}={}){
 const row={id,ticketNo:'SC-UNIT',title:'通知单元夹具（非业务）',ticketType:'delivery',needConstruction:need,dispatchMode:mode,currentNode:node,status,projectId:'project',deliveryRevision:0,deliveryFields:readDeliveryFieldValues({debugStaffId:person,constructionStaffId:need?person:''}),createdBy:'operator',updatedAt:now()};
 const db=database({dly_ticket:[row],dly_staff:[{id:person,name:'夹具执行人',status:'active',platformUserId:'1879439246345450'}]});
 const fields={get:async()=>({values:readDeliveryFieldValues(db.data.dly_ticket[0].deliveryFields),source:readContractDeliverySource({acceptanceRequirement:requirement}),projectName:'夹具项目'}),resolveManager:async()=>({staffId:person})};
 const calls=[],bot={associationCard:async(...args)=>{calls.push(args);return{message_id:'om_fixture'};}};
 const auth={getBatchLarkUserIds:async()=>['lark-fixture']};
 const acceptance=new AcceptanceExecutionService(db,fields,bot,auth);
 return {db,fields,calls,bot,auth,row,acceptance};
}

module.exports={fixture,id};