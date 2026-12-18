const task=await useTaskSpace('调试无子系统填写验证');
const page=task.page('p1');
console.log(await page.evaluate(async()=>{
 const r=await fetch('/app/app_17jva2s4uvj/api/delivery-migrated/mobile-work',{headers:{'x-suda-csrf-token':window.csrfToken}});
 const d=await r.json();
 return {status:r.status,data:d};
}));
