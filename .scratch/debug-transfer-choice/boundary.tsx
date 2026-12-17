export const resolveAppUrl=(url:string)=>url;
export const UniversalLink=({to,children}:any)=><a href={to}>{children}</a>;
export const UserDisplay=({value}:any)=><span>{value}</span>;
export const getDataloom=async()=>({});
export const getDefaultBucketId=()=>'isolated';
async function request(options:any){
  const {url,method='GET',data,params}=options;
  const path=url+(params?'?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined) as any):'');
  const response=await fetch(path,{method,headers:{'content-type':'application/json'},body:data?JSON.stringify(data):undefined});
  const result=await response.json();
  if(!response.ok)throw Object.assign(Error(result.message),{response:{status:response.status,data:result}});
  return{data:result,status:response.status};
}
export const axiosForBackend=Object.assign(request,{
  get:(url:string,options:any={})=>request({url,...options}),
  post:(url:string,data:any)=>request({url,method:'POST',data}),
  put:(url:string,data:any)=>request({url,method:'PUT',data}),
});

export const authClient={session:{redirectToLogin:()=>{(window as any).qaRedirect=true;}}};
