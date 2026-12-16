const task=await useTaskSpace('h5-order-list-source-20261216');
const page=task.page('p1');
await page.evaluate(()=>{
 const d=document.querySelector('iframe').contentDocument;
 d.querySelector('#dtClose').click();
 d.querySelector('#cardCreate').click();
 d.querySelector('#fContract').click();
 const search=d.querySelector('#sheetSearch');
 search.value='AKE-X202612-125';
 search.dispatchEvent(new Event('input',{bubbles:true}));
});
await page.waitForFunction(()=>[...document.querySelector('iframe').contentDocument.querySelectorAll('#sheetList .opt')].some(el=>el.innerText.includes('AKE-X202612-125')),undefined,{timeout:45000});
console.log(await page.evaluate(()=>document.querySelector('iframe').contentDocument.querySelector('#sheetList').innerText.slice(0,3000)));
await page.evaluate(()=>[...document.querySelector('iframe').contentDocument.querySelectorAll('#sheetList .opt')].find(el=>el.innerText.includes('AKE-X202612-125')).click());
await page.waitForFunction(()=>document.querySelector('iframe').contentDocument.querySelector('#fBuildReq')?.value==='需施工',undefined,{timeout:45000});
await page.evaluate(()=>{
 const d=document.querySelector('iframe').contentDocument;
 const set=(id,value)=>{const el=d.getElementById(id);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
 set('fAddress','广东省佛山市禅城区祖庙街道祖庙路21号');
 set('fContact','苏柳方【H5-PC联通测试勿施工】');
 set('fContactPhone','测试单，请勿联系或安排施工');
 set('fOperator','【测试勿施工】H5创建至PC同源验证-20261216');
 set('fConstructionStart','2026-12-17T09:00');
 set('fConstructionEnd','2026-12-17T18:00');
});
await page.waitForFunction(()=>document.querySelector('iframe').contentDocument.querySelector('#fManager')?.innerText.includes('霍志滢'),undefined,{timeout:45000});
console.log(await page.evaluate(()=>{const d=document.querySelector('iframe').contentDocument;return {contract:d.querySelector('#fContract').innerText,address:d.querySelector('#fAddressResolved').innerText,manager:d.querySelector('#fManager').innerText,createDisabled:d.querySelector('#btnSubmit').disabled,operator:d.querySelector('#fOperator').value};}));
