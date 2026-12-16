const fs=require('node:fs'),assert=require('node:assert/strict');
const cookies=JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json','utf8'));
const headers={cookie:cookies.map(c=>c.name+'='+c.value).join('; '),'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value??''};
const origin='https://m9odojouw5.feishuapp.com';
const base=origin+'/app/app_17jva2s4uvj';
async function get(url){
  const response=await fetch(url,{headers,redirect:'manual',signal:AbortSignal.timeout(30000)});
  assert.equal(response.status,200,new URL(url).pathname);
  return response;
}
(async()=>{
  const release=JSON.parse(fs.readFileSync(__dirname+'/release.json','utf8')).data;
  const tasks=await(await get(base+'/api/delivery-migrated/mobile-work')).json();
  const selected=tasks.find(work=>work.ticketNo==='SC-202612-063');
  assert(selected,'当前账号没有SC-202612-063任务');
  const id=selected.id;
  const html=await(await get(base+'/delivery/debugging-assist')).text();
  const scripts=[...html.matchAll(/<script[^>]*src=["']([^"']+\.js)["']/g)].map(m=>m[1]).filter(url=>url.includes('/client/assets/')&&!url.includes('polyfills'));
  assert(scripts.some(url=>url.includes('/'+release.commit_id+'/')),'资源未切换到本次发布提交');
  let trigger=false,assignment=false,ordinary=false;
  for(const script of scripts){
    const js=await(await get(new URL(script,origin))).text();
    trigger ||= js.includes('模拟施工管理系统触发');
    assignment ||= js.includes('确认回填并通知协助人员');
    ordinary ||= js.includes('当前调试资料仅可查看');
  }
  assert(trigger&&assignment&&ordinary);
  const dispatch=await(await get(base+'/api/delivery-migrated/debugging/tickets/'+id+'/assist-dispatch/11111111-1111-4111-8111-111111111111')).json();
  assert.equal(dispatch.state,'expired');
  assert.equal(dispatch.work.ticketNo,'SC-202612-063');
  assert.ok(dispatch.work.info);
  const work=await(await get(base+'/api/delivery-migrated/mobile-work/'+id)).json();
  assert(work.tasks.some(task=>task.id==='debugging'));
  const result={at:new Date().toISOString(),release:release.release_id,commit:release.commit_id,pageStatus:200,trigger,assignment,ordinary,dispatchState:dispatch.state,ticketId:id,ticketNo:dispatch.work.ticketNo,workStatus:200,groupMessagesSent:0,businessWrites:0,scripts};
  fs.writeFileSync(__dirname+'/production-readback.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error.message);process.exitCode=1;});
