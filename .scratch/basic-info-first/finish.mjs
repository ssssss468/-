const task=await useTaskSpace('basic-info-first-20261216');const p=task.page('p1');console.log(await p.evaluate(()=>({url:location.href,text:document.body.innerText.slice(0,900)})));
await task.finish({keep:[]});
