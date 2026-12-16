const fs = await import("node:fs/promises");
const task = await useTaskSpace("debug-card-http-qa-20261216");
const page = task.page("p1");
const report={at:new Date().toISOString(),results:[]};
async function read(label){
 const result=await page.evaluate(()=>({url:location.href,body:document.body.innerText,errors:window.qa.renderErrors,requests:window.qa.requests,successToasts:[...document.querySelectorAll('[data-sonner-toast][data-type="success"]')].map(node=>node.textContent)}));
 report.results.push({label,...result});
 return result;
}
await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?view=info&status=403");
await page.waitForFunction(()=>document.querySelector("[role=alert]")?.textContent.includes("未获分配"));
console.log(await page.snapshot());
await page.evaluate(()=>{window.qa.restore();[...document.querySelectorAll("button")].find(button=>button.textContent==="重新加载").click();});
await page.waitForFunction(()=>document.body.textContent.includes("SC-ISOLATED-064")&&!document.querySelector("[role=alert]"));
const recovered=await read("403实际重新加载恢复200详情");
if(recovered.errors.length||!recovered.body.includes("工单详情"))throw Error("403 retry failed");
await page.goto("http://127.0.0.1:5186/delivery/m?status=200");
await page.waitForFunction(()=>document.body.textContent.includes("SC-ISOLATED-064"));
console.log(await page.snapshot());
const list=await read("本人200列表及调试任务");
if(!list.body.includes("调试任务")||list.errors.length)throw Error("own list failed");
await page.evaluate(()=>[...document.querySelectorAll("a")].find(anchor=>anchor.textContent==="查看详情").click());
await page.waitForFunction(()=>document.body.textContent.includes("工单详情"));
await read("真实列表查看详情链接");
for(const status of [404,500]){
 await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?view=info&status="+status);
 await page.waitForFunction(()=>!!document.querySelector("[role=alert]"));
 const result=await read("HTTP"+status+"任务详情可解释错误");
 if(result.errors.length||!result.body.includes(status===404?"工单不存在":"服务暂不可用"))throw Error("status "+status+" failed");
}
for(const screen of ["construction","debugging","acceptance"]){
 await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?screen="+screen+"&status=403");
 await page.waitForFunction(()=>!document.body.textContent.includes("正在读取"));
 const result=await read("实际"+screen+"执行组件403");
 if(result.errors.length||result.body.includes("GLOBAL RENDER ERROR"))throw Error(screen+" render failed");
}
await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?screen=acceptance&status=200");
await page.waitForFunction(()=>document.querySelector('textarea[aria-label="验收备注"]'));
console.log(await page.snapshot());
await page.evaluate(()=>{
 const input=document.querySelector('textarea[aria-label="验收备注"]');
 Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(input,"隔离验收保存403测试");
 input.dispatchEvent(new Event("input",{bubbles:true}));
});
await page.evaluate(()=>[...document.querySelectorAll("button")].find(button=>button.textContent==="暂存").click());
await page.waitForFunction(()=>window.qa.requests.some(request=>request.method==="post")&&document.body.textContent.includes("未获分配"));
const save=await read("实际验收暂存403拒绝成功回调");
if(save.errors.length||save.successToasts.length)throw Error("save403 success leak");
await page.goto("http://127.0.0.1:5186/delivery/m/work/fixture064?status=403&guard=off");
await page.waitForFunction(()=>!!document.querySelector("[data-global-error]"));
const baseline=await read("未安装修复时复现原始filter崩溃");
if(!baseline.errors.some(error=>error.includes("filter")))throw Error("original bug did not reproduce");
await fs.writeFile("C:/Users/AZP-G0568/.codex/worktrees/ais-debug-card-identity/aiservice-src/.scratch/debug-card-identity/results/http-dom-verification.json",JSON.stringify(report,null,2));
console.log(report.results.map(({label,body,errors,requests})=>({label,body:body.slice(0,180),errors,requestCount:requests.length})));
