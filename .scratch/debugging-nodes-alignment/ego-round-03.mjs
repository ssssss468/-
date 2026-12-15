const task=await useTaskSpace('调试节点本地验收');
const page=task.page('p1');
await page.evaluate(()=>{
 for(const [placeholder,text] of [['请填写现场设备与工单清单不一致的原因','现场增加设备，清单待补齐'],['请填写施工问题及整改措施','接线问题已现场整改并记录']]){
 const el=document.querySelector('textarea[placeholder="'+placeholder+'"]');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,text);el.dispatchEvent(new Event('input',{bubbles:true}));
 }
});
console.log(await page.evaluate(()=>({width:innerWidth,height:innerHeight,selects:[...document.querySelectorAll('select')].map(el=>el.value),notes:[...document.querySelectorAll('textarea')].map(el=>el.value),complete:[...document.querySelectorAll('button')].filter(el=>el.textContent==='完成现场核查').map(el=>({disabled:el.disabled,text:el.textContent})),attachments:[...document.querySelectorAll('a')].map(el=>({name:el.textContent,url:el.href}))})));
console.log({screenshot:await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-debugging-nodes/aiservice-src/.scratch/debugging-nodes-alignment/verify/external-inspection-ego.png',fullPage:true})});
console.log(await page.snapshot({scope:'full_page'}));
