const task=await useTaskSpace('subsystem-create-development-20261216');const page=task.page('p1');console.log(await page.snapshot({scope:'full_page'}));
console.log(await page.evaluate(async()=>{const r=await fetch(location.pathname.split('/delivery/')[0]+'/api/delivery-migrated/subsystem-management/options?search='+encodeURIComponent('测试'));return {status:r.status,data:await r.json()};}));
