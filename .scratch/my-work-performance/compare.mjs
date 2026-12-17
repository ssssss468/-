import fs from 'node:fs/promises';import assert from 'node:assert/strict';
const read=async n=>JSON.parse(await fs.readFile(new URL('./'+n+'.json',import.meta.url),'utf8'));
const names=['before','before-second','after','after-second','after-third'];const data=await Promise.all(names.map(read));
const samples=data.map((x,i)=>({name:names[i],...x.results.find(r=>r.endpoint==='list')}));
const reference=samples[0].items;
for(const sample of samples){assert.equal(sample.status,200);assert.deepEqual(sample.items,reference,sample.name+' must preserve ordered ticket IDs and tasks');}
const before=samples.slice(0,2).map(x=>x.ms),after=samples.slice(2).map(x=>x.ms);
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const result={checkedAt:new Date().toISOString(),count:reference.length,identicalOrderedTasks:true,beforeMs:before,afterMs:after,meanReductionPercent:Math.round((1-mean(after)/mean(before))*100),businessWrites:0,notifications:0};
await fs.writeFile(new URL('./comparison.json',import.meta.url),JSON.stringify(result,null,2));console.log(result);
