const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {fixture,completed}=require('../scripts/check-debugging-inspection-service.cjs');
const photo=name=>({name,url:`https://files.test/${name}`,filePath:`debugging/order-1/${name}`});
const a=photo('a.jpg'),b=photo('b.png'),c=photo('c.webp');
function make(){const f=fixture({state:completed()});f.fieldDoc.values.constructionChecklistUrl='https://files.test/list.pdf';return f;}
function draft(f,...pictures){const d=structuredClone(f.state.draft); d.files.constructionConfirmation=pictures;return d;}
test('each save archives only fresh images and preserves previous batches across reloads and retries',async()=>{
 const f=make();const cmd={action:'save',draft:draft(f,a,b),requestId:randomUUID(),revision:0};
 await f.send(cmd);await f.send(cmd);
 assert.equal(f.state.draft.files.constructionConfirmation,undefined);
 await assert.rejects(f.send({action:'save',draft:f.state.draft}),/本次施工确认表/);
 await assert.rejects(f.send({action:'save',draft:draft(f,b)}),/重复/);
 await f.send({action:'save',draft:draft(f,c)});
 const view=await f.get('reviewer',true);
 assert.deepEqual(view.saves.map(s=>s.draft.files.constructionConfirmation),[[a,b],[c]]);
 assert.equal(view.state.draft.values.constructionResult,'合格');
 await assert.rejects(f.send({action:'receipt'}),/施工确认表/);
});
test('invalid and foreign files fail, a new inspection can complete and its receipt retains read-only images',async()=>{
 const f=make();for(const files of [[photo('bad.pdf')],[a,a],[{...a,filePath:'debugging/other/a.jpg'}]])await assert.rejects(f.send({action:'save',draft:draft(f,...files)}),/仅支持图片|重复|当前工单/);
 await f.send({action:'save',draft:draft(f,a)});
 await assert.rejects(f.send({action:'task',task:'inspection',draft:f.state.draft}),/施工确认表/);
 await f.send({action:'task',task:'inspection',draft:draft(f,b,c)});
 await f.send({action:'receipt'});
 const view=await f.get();assert.deepEqual(view.state.receiptConfirmations[0].files,[b,c]);assert.deepEqual(view.saves[0].draft.files.constructionConfirmation,[a]);
 assert.equal(view.state.draft.files.constructionConfirmation,undefined);
});
