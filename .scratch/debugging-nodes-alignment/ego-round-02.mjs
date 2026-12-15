const task=await useTaskSpace('调试节点本地验收');
const page=task.page('p1');
console.log(await page.evaluate(()=>{
 const select=(label,value)=>{const root=[...document.querySelectorAll('label')].find(x=>x.querySelector('span')?.textContent===label);const el=root.querySelector('select');el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));};
 select('设备清单是否一致','不一致');select('施工结果','非我司施工不合格');return 'changed select values';
}));
console.log(await page.snapshot());
