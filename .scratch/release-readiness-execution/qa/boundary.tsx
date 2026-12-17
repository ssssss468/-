export const resolveAppUrl=(value:string)=>value;
export const UniversalLink=({to,children}:any)=><a href={to}>{children}</a>;
export const UserDisplay=({value}:any)=><span>{value}</span>;
export const getDefaultBucketId=()=>'isolated';
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File,options:any)=>{
  const result=await fetch('/qa/upload?name='+encodeURIComponent(file.name),{method:'PUT',body:file});
  if(!result.ok)return {error:Error('隔离上传失败'),data:null};
  return {error:null,data:{download_url:location.origin+'/attachment/'+encodeURIComponent(options.filePath),file_path:options.filePath}};
}})}});
async function request(url:string,body?:unknown) {
  const response=await fetch(url,{method:body?'POST':'GET',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.message),{response:{status:response.status,data:{error:{message:data.message}}}});
  return {data,status:response.status};
}
export const axiosForBackend={get:(url:string)=>request(url),post:(url:string,body:unknown={})=>request(url,body)};
