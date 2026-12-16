const metadata={
 connected:true,writesEnabled:true,
 access:{read:['projects','workArchive','responsibilities','parties','contacts','providers','staff','grids'],managePermissions:true},
};
export const serviceCenter={metadata:async()=>metadata};
const work={
 id:'fixture-work',ticketNo:'SC-RESPONSIVE-001',projectName:'手机电脑共用的长项目名称与完整地址核查',
 serviceAddress:'广东省佛山市禅城区测试地址，保留完整文本和返回位置',
 createdAt:'2026-12-16T00:00:00Z',context:{title:'隔离工单',status:'pending_debugging',currentNode:'debugging'},tasks:[{id:'debugging',label:'调试任务',progress:'待关联子系统'}],
};
const person='很长的协助调试服务商名称LongProviderNameForResponsiveLayoutAndReadableSelection';
let assistComplete=false;
const dataFor=(url:string)=>url.includes('/mobile-work/context')?{userId:'fixture',staffId:'fixture',staffName:'隔离验证人员',canManage:false}
 :url.includes('/assist-dispatch/')?{revision:1,state:assistComplete?'completed':'pending',assigneeName:assistComplete?person:null,assistDebugStaffName:null,options:[{id:'staff1',name:person}],work}
 :url.endsWith('/mobile-work')?[work]
 :url.includes('/mobile-work/fixture-work')?work
 :{canManage:true,canManageLicenses:true};
export const axiosForBackend=Object.assign(async()=>({data:metadata}),{get:async(url:string)=>({data:dataFor(url)}),post:async()=>{assistComplete=true;return {data:{success:true}};}});
export const resolveAppUrl=(url:string)=>url;
export const UniversalLink=({to,children}:any)=><a href={to}>{children}</a>;
export const getDefaultBucketId=()=>'fixture';
export const getDataloom=async()=>{throw Error('This responsive fixture does not upload files');};
export const UserDisplay=()=>null;
export const logger={error(){},warn(){},info(){},debug(){}};
export const getEnv=()=>({});
export const getAssetsUrl=(value:string)=>value;
export class UserProfileService{async getUserProfile(){return {};}}
export class UserService{async searchUsers(){return {items:[]};}}
