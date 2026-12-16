const ticket={id:'test',ticketNo:'SC-TEST-001',title:'隔离页面测试',currentNode:'debugging',status:'pending_debugging',projectId:'p',dispatchMode:'remote'};
const info={revision:1,canAssist:true,debugStaffId:'primary',debugStaffName:'原调试人员',assistDebugStaffId:'',assistDebugStaffName:null,options:[{id:'primary',name:'原调试人员'},{id:'helper',name:'测试协助人'}]};
window.calls=[];
export const axiosForBackend={get:async(url,config)=>{if(url.endsWith('/assist-debug'))return {data:{...info}};if(url.endsWith('/tickets'))return {data:{items:config?.params?.ticketNo==='missing'?[]:[ticket],total:1}};return {data:ticket,status:200}},post:async(url,body)=>{window.calls.push({url,body});await new Promise(r=>setTimeout(r,200));if(window.fail){throw {response:{data:{error:{message:'工单已更新，请刷新后重试'}}}}}info.revision++;info.assistDebugStaffId=body.staffId;info.assistDebugStaffName='测试协助人';return {data:{...info}}}};

