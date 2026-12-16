import type { ReactNode } from 'react';
export const resolveAppUrl=(url:string)=>url;
export const UniversalLink=({children,to,...rest}:{children:ReactNode;to:string;[key:string]:unknown})=><a href={to} {...rest}>{children}</a>;
export const UserDisplay=({value}:{value:unknown})=><span>{String(value)}</span>;
export const getDefaultBucketId=()=> 'isolated';
export const locateForCheckin=async()=>{throw Error('隔离验证不提供真实定位，请使用真实环境定位验收。');};
export const getDataloom=async()=>({storage:{from:()=>({uploadFile:async(file:File)=>({
  error:null,data:{download_url:'http://127.0.0.1:5267/isolated-attachment.png',file_path:'debugging/order-1/'+encodeURIComponent(file.name)},
})})}});
async function request(url:string,method:string,body?:unknown){
  const response=await fetch(url,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  const data=await response.json();
  if(!response.ok)throw Object.assign(Error(data.message),{response:{data:{error:{message:data.message}}}});
  return {data};
}
export const axiosForBackend={get:(url:string)=>request(url,'GET'),post:(url:string,body:unknown)=>request(url,'POST',body),
  put:(url:string,body:unknown)=>request(url,'PUT',body)};
