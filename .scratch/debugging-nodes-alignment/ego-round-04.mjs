const task=await useTaskSpace('调试节点本地验收');
const page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});
console.log(await page.evaluate(()=>({width:innerWidth,height:innerHeight,outerWidth,outerHeight,screenWidth:screen.width})));
console.log({screenshot:await page.screenshot({path:'C:/Users/AZP-G0568/.codex/worktrees/ais-debugging-nodes/aiservice-src/.scratch/debugging-nodes-alignment/verify/external-inspection-mobile-390.png',fullPage:true})});
