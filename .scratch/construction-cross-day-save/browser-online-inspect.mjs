const task=await useTaskSpace('construction cross day save'),page=task.page('p1');
console.log(await page.snapshot({scope:'full_page'}));
console.log(await page.evaluate(()=>({editables:[...document.querySelectorAll('textarea,input,[contenteditable=true]')].map(node=>({tag:node.tagName,type:node.type,role:node.getAttribute('role'),className:node.className,placeholder:node.getAttribute('placeholder')}))})));
