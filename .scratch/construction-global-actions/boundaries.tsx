import type {ReactNode} from 'react';
export const resolveAppUrl=(url:string)=>url;
export const UniversalLink=({children,to,...props}:{children:ReactNode;to:string})=><a href={to} {...props}>{children}</a>;
export const getDefaultBucketId=()=> 'isolated';
export const locateForCheckin=async()=>{throw Error('隔离页面不提供真实定位');};
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File,options:{filePath:string})=>{
 const r=await fetch('/api/fixture/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({filePath:options.filePath,name:file.name})});const p=await r.json();return r.ok?{error:null,data:p}:{error:Error(p.message),data:null};
}})}});
export async function axiosForBackend<T>({url,method,data}:{url:string;method:string;data?:unknown}):Promise<{data:T}>{
 const r=await fetch(url,{method,headers:{'content-type':'application/json'},body:data?JSON.stringify(data):undefined});const payload=await r.json();
 if(!r.ok)throw Object.assign(Error(payload.message),{response:{status:r.status,data:{error:{message:payload.message}}}});return {data:payload};
}
