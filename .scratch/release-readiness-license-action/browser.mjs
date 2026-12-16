const fs=await import('node:fs/promises');
const {fileURLToPath}=await import('node:url');
const dir=fileURLToPath(new URL('.',import.meta.url));
const {origin}=JSON.parse(await fs.readFile(dir+'/origin.json','utf8'));
const name='license-action-page-regression';
const existing=(await listTaskSpaces()).find(space=>space.name===name);
const task=existing?await useTaskSpace(name):await createTaskSpace(name);
const page=task.page('p1');
const results=[];
for(const kind of ['cancel','relaunch'])for(const outcome of ['success','failure']){
 await page.goto(origin);
 await page.waitForFunction(()=>window.actionFixture?.requests.length===1,undefined,{timeout:10000});
 const result=await page.evaluate(async({kind,outcome})=>{
  const steps=[];
  const check=(name,value,evidence)=>{steps.push({name,passed:!!value,evidence});if(!value)throw Error(name);};
  const wait=async condition=>{
   for(let index=0;index<160;index++){
    if(condition())return;
    await new Promise(resolve=>setTimeout(resolve,25));
   }
   throw Error('DOM condition timeout');
  };
  const fixture=window.actionFixture;
  const status=kind==='cancel'?1:5;
  const label=kind==='cancel'?'撤回':'重新发起';
  const finish=(index,name)=>fixture.finish(index,name,status);
  const code=()=>document.querySelector('tbody')?.textContent||'';
  try{
   finish(0,'INITIAL');
   await wait(()=>code().includes('INITIAL'));
   const filter=document.getElementById('pro_name');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(filter,'CURRENT-FILTER');
   filter.dispatchEvent(new Event('input',{bubbles:true}));
   document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
   await wait(()=>fixture.requests.length===2);
   check('filter query uses current text',fixture.requests[1].body.pro_name==='CURRENT-FILTER');
   finish(1,'PAGE-1');
   await wait(()=>code().includes('PAGE-1'));
   [...document.querySelectorAll('button')].find(button=>button.textContent.trim()===label).click();
   await wait(()=>fixture.requests.length===3);
   check('real action starts deferred request',fixture.requests[2].kind===kind,fixture.requests[2]);
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(filter,'UPDATED-FILTER');
   filter.dispatchEvent(new Event('input',{bubbles:true}));
   document.querySelector('form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
   await wait(()=>fixture.requests.length===4);
   check('new filter query resets to page 1',fixture.requests[3].body.pro_name==='UPDATED-FILTER'&&fixture.requests[3].body.page===1);
   finish(3,'UPDATED-FILTER-PAGE-1');
   await wait(()=>code().includes('UPDATED-FILTER-PAGE-1'));
   document.querySelector('.ant-pagination-item[title="2"]').click();
   await wait(()=>fixture.requests.length===5);
   check('pagination queries page 2',fixture.requests[4].body.page===2);
   finish(4,'PAGE-2');
   await wait(()=>code().includes('PAGE-2'));
   check('current page indicator is 2',document.querySelector('.ant-pagination-item-active').title==='2');
   if(outcome==='success'){
    fixture.finish(2);
    await wait(()=>fixture.requests.length===6);
    const refresh=fixture.requests[5];
    check('completed action refreshes latest page',refresh.body.page===2,refresh.body);
    check('completed action preserves current filter',refresh.body.pro_name==='UPDATED-FILTER',refresh.body);
    finish(5,'PAGE-2-AFTER-ACTION');
    await wait(()=>code().includes('PAGE-2-AFTER-ACTION'));
    check('rows and pagination agree after action',document.querySelector('.ant-pagination-item-active').title==='2'&&!code().includes('PAGE-1'));
   }else{
    fixture.fail(2);
    await wait(()=>document.body.innerText.includes(kind==='cancel'?'撤回失败':'重新发起失败'));
    check('failed action does not issue stale reload',fixture.requests.length===5);
    check('failed action retains page 2 rows and filter',code().includes('PAGE-2')&&document.querySelector('.ant-pagination-item-active').title==='2'&&filter.value==='UPDATED-FILTER');
   }
   return {kind,outcome,passed:true,steps,requests:fixture.requests};
  }catch(error){return {kind,outcome,passed:false,error:String(error),steps,requests:fixture.requests,text:document.body.innerText};}
 },{kind,outcome});
 results.push(result);
}
const result={passed:results.every(item=>item.passed),results};
await fs.writeFile(dir+'/result.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
console.log(await page.snapshot());
