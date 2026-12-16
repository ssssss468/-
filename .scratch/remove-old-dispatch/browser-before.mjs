const task = await useTaskSpace("remove-old-dispatch-20261216");
const page = task.page("p1");
console.log(await page.evaluate(() => ({
  ticketVisible:document.body.textContent.includes("SC-202612-064"),
  oldPanel:document.body.textContent.includes("调试服务商派单"),
  loading:document.body.textContent.includes("正在读取") || document.body.textContent.includes("载入"),
  text:document.body.innerText.slice(-300)
})));
