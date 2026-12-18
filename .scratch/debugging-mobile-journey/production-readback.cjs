const fs=require('node:fs')
const path=require('node:path')
const cookies=JSON.parse(fs.readFileSync(path.join(process.env.USERPROFILE,'.pw-browser/aiservice-session.json'),'utf8'))
const headers={
 cookie:cookies.map(c=>c.name+'='+c.value).join('; '),
 'x-suda-csrf-token':cookies.find(c=>c.name==='suda-csrf-token')?.value||'',
}
const base='https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj'
const id='c7708111-b248-4a94-bcc6-1d9ffab53b71'
async function read(route){
 const response=await fetch(base+route,{headers,redirect:'manual',signal:AbortSignal.timeout(20000)})
 let json
 try{json=await response.json()}catch{}
 return {http:response.status,data:json}
}
;(async()=>{
 const [execution,work]=await Promise.all([
  read('/api/delivery-migrated/debugging/tickets/'+id),
  read('/api/delivery-migrated/mobile-work/'+id),
 ])
 const result={
  at:new Date().toISOString(),
  execution:{http:execution.http,currentNode:execution.data?.currentNode,status:execution.data?.status,canEdit:execution.data?.canEdit,visits:execution.data?.state?.visits?.length,appointmentAt:execution.data?.state?.appointmentAt},
  task:{http:work.http,debugging:work.data?.tasks?.find(t=>t.id==='debugging')},
 }
 console.log(JSON.stringify(result,null,2))
 if(execution.http!==200||work.http!==200)process.exitCode=1
})().catch(error=>{console.error(error.message);process.exitCode=1})
