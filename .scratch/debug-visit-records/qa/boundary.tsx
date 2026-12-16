export const resolveAppUrl=(s:string)=>s;
export const UniversalLink=({to,children}:any)=><a href={to}>{children}</a>;
export const UserDisplay=({value}:any)=><span>{value}</span>;
export const getDefaultBucketId=()=>'isolated';
export const locateForCheckin=async()=>{if((window as any).locationFailure)throw Error('隔离测试定位失败，请重试');return {longitude:113.1,latitude:23.2,address:'隔离定位边界'};};
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File,options:any)=>{
 const url=location.origin+'/attachment/'+encodeURIComponent(options.filePath);
 const result=await fetch(url,{method:'PUT',body:file});if(!result.ok)throw Error('测试文件写入失败');
 return {error:null,data:{download_url:url,file_path:options.filePath}};
}})}});
async function request(url:string,body?:unknown){const res=await fetch(url,{method:body?'POST':'GET',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const data=await res.json();if(!res.ok)throw Object.assign(Error(data.message),{response:{status:res.status,data:{error:{message:data.message}}}});return {data};}
export const axiosForBackend={get:(url:string)=>request(url),post:request};
