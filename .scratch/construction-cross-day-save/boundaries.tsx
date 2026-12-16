import type {ReactNode} from 'react';
export const resolveAppUrl=(url:string)=>url;
export const UniversalLink=({children,to,...props}:{children:ReactNode;to:string})=><a href={to} {...props}>{children}</a>;
export const getDefaultBucketId=()=> 'isolated';
export const locateForCheckin=async()=>{throw Error('隔离验证不提供真实定位');};
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File,options:{filePath:string})=>({
  error:null,data:{download_url:'http://127.0.0.1:5284/attachment.png',file_path:options.filePath},
})})}});
export async function axiosForBackend<T>({url,method,data}:{url:string;method:string;data?:unknown}):Promise<{data:T}>{
  const response=await fetch(url,{method,headers:{'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
  const payload=await response.json();
  if(!response.ok)throw Object.assign(Error(payload.message),{response:{status:response.status,data:{error:{message:payload.message}}}});
  return {data:payload};
}
