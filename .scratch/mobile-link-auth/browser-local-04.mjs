const task=await useTaskSpace('employee-mobile-link-auth');const page=task.page('p1');const checks=[];
for(const width of [320,390,430]){
 await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});
 checks.push(await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,text:document.body.innerText,phone:document.querySelector('input[type=tel]')?.value,buttons:[...document.querySelectorAll('button')].map(x=>({text:x.textContent,height:x.getBoundingClientRect().height}))})));
}
for(const row of checks){if(row.scroll>row.width||!row.text.includes('隔离测试验证码有误')||row.buttons.some(b=>b.height<44))throw Error(JSON.stringify(row));}
const fs=await import('node:fs/promises');await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/mobile-link-auth/ui-local-results.json',JSON.stringify(checks,null,2));
console.log(checks.map(x=>({width:x.width,scroll:x.scroll,buttons:x.buttons})));console.log(await page.snapshot());
