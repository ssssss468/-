const fs = require('node:fs');
const path = require('node:path');
const cookies = JSON.parse(fs.readFileSync('C:/Users/AZP-G0568/.pw-browser/aiservice-session.json', 'utf8'));
const host = 'm9odojouw5.feishuapp.com';
const matching = cookies.filter(c => host.endsWith(c.domain.replace(/^\./,'')));
const headers = {
  cookie: matching.map(c => c.name + '=' + c.value).join('; '),
  'x-suda-csrf-token': matching.find(c => c.name === 'suda-csrf-token')?.value ?? '',
};
const base = 'https://' + host + '/app/app_17jva2s4uvj';
const id = '0e25751b-0f74-4dee-ab37-b9ce727b37b9';
const paths = [
  '/api/service-center/metadata', '/api/delivery-migrated/access',
  ...['projects','parties','contacts','providers','staff','grids'].map(k => '/api/service-center/records/'+k+'?pageSize=1'),
  '/api/service-center/responsibility-contracts?pageSize=1',
  '/api/delivery-migrated/tickets?page=1&pageSize=1',
  '/api/delivery-migrated/tickets/'+id,
  '/api/delivery-migrated/mobile-work/context',
  '/api/delivery-migrated/mobile-work',
  '/api/delivery-migrated/mobile-work/'+id,
  '/api/delivery-migrated/project-association/'+id+'/ticket',
  '/api/delivery-migrated/software-licenses/configuration',
  '/api/work-orders', '/api/work-archive',
  '/customer-api/session',
];
async function read(url) {
  const response = await fetch(base + url, {headers,redirect:'error',signal:AbortSignal.timeout(45000)});
  const body = await response.json().catch(() => ({}));
  const result = {path:url,status:response.status, keys:Object.keys(body), at:new Date().toISOString()};
  if (!response.ok) result.message = String(body.message ?? '').slice(0,250);
  if (url.endsWith('/metadata')) {
    result.connected = body.connected;
    result.entities = (body.entities ?? []).map(e=>({key:e.key,readOnly:e.readOnly,fields:e.fields}));
    result.access = body.access;
  }
  if (body.total !== undefined) result.total = body.total;
  if (body.revision !== undefined) result.revision = body.revision;
  for (const key of ['items','orders','tasks']) if(Array.isArray(body[key])) result[key+'Count']=body[key].length;
  return result;
}
(async()=>{
  const results=[];
  for(let i=0;i<paths.length;i+=4){
    const group=await Promise.allSettled(paths.slice(i,i+4).map(read));
    group.forEach((r,j)=>results.push(r.status==='fulfilled'?r.value:{path:paths[i+j],error:String(r.reason)}));
  }
  fs.mkdirSync(path.resolve('.scratch/release-readiness/results'),{recursive:true});
  fs.writeFileSync('.scratch/release-readiness/results/production-readonly.json',JSON.stringify(results,null,2));
  console.log(results.map(r=>({path:r.path,status:r.status,message:r.message,error:r.error,total:r.total,connected:r.connected})));
})().catch(e=>{console.error(e.message);process.exitCode=1});
