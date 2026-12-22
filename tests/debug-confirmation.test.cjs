const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {fixture,completed,now}=require('../scripts/check-debugging-inspection-service.cjs');
const photo=name=>({name,url:`https://files.test/${name}`,filePath:`debugging/order-1/${name}`});
const a=photo('a.jpg'),b=photo('b.png'),c=photo('c.webp');
function make(){const state=completed();const visit=state.visits[0];const point={at:now||'2026-12-15T10:00:00.000Z',longitude:113,latitude:23,address:'隔离测试地址',staffId:visit.staffId,userId:visit.userId};visit.checkout=point;visit.outAt=point.at;visit.returned=point;const f=fixture({state});f.fieldDoc.values.constructionChecklistUrl='https://files.test/list.pdf';return f;}
function draft(f,...pictures){const d=structuredClone(f.state.draft); d.files.constructionConfirmation=pictures;return d;}
test('saving keeps the current construction confirmation and receipt archives it once',async()=>{
 const f=make();
 await f.send({action:'save',draft:draft(f,a,b),requestId:randomUUID()});
 assert.deepEqual(f.state.draft.files.constructionConfirmation,[a,b]);
 await f.send({action:'save',draft:draft(f,a,b),requestId:randomUUID()});
 assert.deepEqual(f.state.draft.files.constructionConfirmation,[a,b]);
 await f.send({action:'task',task:'inspection',draft:draft(f,a,b)});
 await f.send({action:'receipt'});
 const view=await f.get();
 assert.deepEqual(view.state.receiptConfirmations[0].files,[a,b]);
 assert.equal(view.state.draft.files.constructionConfirmation,undefined);
});
test('invalid and foreign files fail, and a receipt needs the current confirmation',async()=>{
 const f=make();
 for(const files of [[photo('bad.pdf')],[a,a],[{...a,filePath:'debugging/other/a.jpg'}]])
  await assert.rejects(f.send({action:'task',task:'inspection',draft:draft(f,...files)}),/仅支持图片|重复|当前工单/);
 await f.send({action:'save',draft:draft(f,a),requestId:randomUUID()});
 const empty=structuredClone(f.state.draft);
 delete empty.files.constructionConfirmation;
 await f.send({action:'save',draft:empty,requestId:randomUUID()});
 await assert.rejects(f.send({action:'receipt'}),/施工确认表/);
 await f.send({action:'task',task:'inspection',draft:draft(f,b,c)});
 await f.send({action:'receipt'});
 const view=await f.get();
 assert.deepEqual(view.state.receiptConfirmations[0].files,[b,c]);
 assert.equal(view.state.draft.files.constructionConfirmation,undefined);
});
