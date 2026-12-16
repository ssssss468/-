const task = await createTaskSpace("construction-review-edit-qa-20261216");
const page = task.page("p1");
await fetch("http://127.0.0.1:5187/qa/control",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({reset:true})});
await page.goto("http://127.0.0.1:5187/delivery/construction-review/isolated064");
await page.waitForFunction(() => !!document.querySelector('select[aria-label="审核结果"]'));
console.log(await page.snapshot({scope:"full_page"}));
