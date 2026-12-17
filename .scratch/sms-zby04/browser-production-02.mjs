const task=await useTaskSpace('employee-mobile-link-auth');const page=task.page('p1');
const widths=[];for(const width of [320,390,430]){await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:true});widths.push(await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,codeLength:document.getElementById('employee-code')?.maxLength})));}if(widths.some(x=>x.scroll>x.width||x.codeLength!==4))throw Error(JSON.stringify(widths));
const fs=await import('node:fs/promises');await fs.writeFile('C:/Users/AZP-G0568/.codex/worktrees/ais-mobile-link-auth/aiservice-src/.scratch/sms-zby04/ui-production-widths.json',JSON.stringify(widths,null,2));
console.log(widths);
