import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const task = await useTaskSpace('grid-association-independent-review-20261216');
const page = task.page('p1');
await page.evaluate(()=>{
for(const [selector,value]of[['#grid-create-name','恢复同一正式子系统'],['#grid-create-software','ACMS']]){
const element=document.querySelector(selector);
Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(element,value);
element.dispatchEvent(new Event('input',{bubbles:true}));
}
document.querySelector('input[type="checkbox"]').click();
});
await page.evaluate(()=>[...document.querySelectorAll('button')].find(element=>element.textContent==='创建并选择').click());
await page.waitForFunction(()=>document.body.textContent.includes('上游已成功写入'));
const first=JSON.parse((await page.fetch('/qa/state')).body).requests.find(request=>request.requestId);
assert.ok(first);
await page.evaluate(()=>[...document.querySelectorAll('button')].find(element=>element.textContent==='关闭并保留已创建档案').click());
await page.evaluate(()=>document.querySelector('#open-create').click());
await page.waitForFunction(()=>!!document.querySelector('#grid-create-name'));
assert.equal(await page.evaluate(()=>document.querySelector('#grid-create-name').value),'恢复同一正式子系统');
assert.equal(await page.evaluate(()=>document.querySelector('#grid-create-name').disabled),true);
await page.reload();
await page.waitForFunction(()=>!!document.querySelector('#open-create'));
await page.evaluate(()=>document.querySelector('#open-create').click());
await page.waitForFunction(()=>!!document.querySelector('#grid-create-name'));
assert.equal(await page.evaluate(()=>document.querySelector('#grid-create-name').value),'恢复同一正式子系统');
await page.evaluate(()=>[...document.querySelectorAll('button')].find(element=>element.textContent==='重试并恢复创建结果').click());
await page.waitForFunction(()=>!!window.reviewCreated);
const state=JSON.parse((await page.fetch('/qa/state')).body);
const creations=state.requests.filter(request=>request.requestId);
assert.equal(creations.length,2);
assert.equal(creations[0].requestId,creations[1].requestId);
assert.deepEqual(creations[0],creations[1]);
assert.equal(await page.evaluate(()=>sessionStorage.getItem('ais-grid-creation:review:subsystem:recProject')),null);
const checks=['其他页新建对象无需在当前候选页即可选中并提交','502带creationMayExist的创建结果关闭重开保留填写与UUID','刷新后重新打开仍恢复待决请求','重试提交相同UUID和完整payload','明确成功后清理待决请求'];
await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/review-qa/results.json',JSON.stringify({scope:'真实组件+隔离HTTP，不是生产建档',checks,creations},null,2));
console.log(JSON.stringify({checks}));
