
export const axiosForBackend=Object.assign(({method='GET',url,data})=>window.api(method,url,data),{get:(url,options)=>window.api('GET',url,null,options),post:(url,body)=>window.api('POST',url,body),put:(url,body)=>window.api('PUT',url,body)});
export const resolveAppUrl=x=>'https://example.com/app'+x,getDataloom=()=>{},getDefaultBucketId=()=>{},locateForCheckin=async()=>({});
export default ()=>null;
