const task=await useTaskSpace('施工调试客户评价二维码-20261217'),page=task.page('p1');
console.log(await page.evaluate(()=>({url:location.href,token:window.doc?.state.customerToken,posts:window.posts,images:[...document.querySelectorAll('img')].map(n=>({alt:n.alt,src:n.src.slice(0,80)}))})));
console.log(await page.snapshot({scope:'full_page'}));
