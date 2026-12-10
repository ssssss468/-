// Read-only integration verification. No demo, formal, or SQL writes.
require('dotenv').config({path:'.env.local',quiet:true});require('reflect-metadata');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {BaseRepository}=require('../dist/server/modules/service-center/base.repository.js');
const {SubsystemCatalogService}=require('../dist/server/modules/service-center/subsystem-catalog.service.js');
const {ProjectResourcesService}=require('../dist/server/modules/service-center/project-resources.service.js');
(async()=>{
 const base=new BaseRepository();base.write=()=>{throw new Error('禁止业务写入');};
 const catalog=new SubsystemCatalogService(base),projectResources=new ProjectResourcesService(base,catalog);
 const first=await catalog.list({pageSize:20});assert.equal(first.items.length,20);assert.ok(first.hasMore);
 const second=await catalog.list({pageSize:20,cursor:first.nextCursor});assert.ok(second.items.length);assert.ok(!second.items.some(r=>first.items.some(s=>s.id===r.id)));
 const sample=first.items.find(r=>r.values['所属项目'].length);assert.ok(sample);const projectId=sample.values['所属项目'][0];
 const global=await catalog.list({projectId,pageSize:20}),tab=await projectResources.read(projectId,'subsystems',{pageSize:20});
 assert.deepEqual(global.items,tab.items);assert.deepEqual(global.total,tab.total);
 assert.ok(global.items.every(r=>r.values['所属项目'].includes(projectId)));
 assert.ok(first.items.every(r=>!Object.hasOwn(r.values,'关联合同')));
 const search=await catalog.list({search:sample.name,pageSize:20});assert.ok(search.items.some(r=>r.id===sample.id));
 const result={passed:true,total:first.total,firstPage:first.items.length,secondPage:second.items.length,projectId,sampleId:sample.id,sampleName:sample.name,projectSubsystemCount:tab.total,noDirectContractRelation:true,sameProjectResults:true,readOnly:true};
 fs.mkdirSync('output',{recursive:true});fs.writeFileSync('output/subsystem-base-read-verification.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 fs.writeFileSync('output/subsystem-ui-fixture.json',JSON.stringify({first,second,search,sampleName:sample.name}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
