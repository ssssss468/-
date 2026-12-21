// node scripts/check-construction-customer-identity.cjs
const fs=require('fs'),ts=require('../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript'),Module=require('module'),path=require('path');
const file=path.resolve(__dirname,'../server/modules/delivery/legacy/modules/ticket/construction-execution.controller.ts');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{fileName:f,compilerOptions:{module:1,target:9,experimentalDecorators:true}}).outputText,f);
const original=Module._load;
Module._load=function(id,parent,...args){if(id==='@nestjs/common'||id==='@lark-apaas/fullstack-nestjs-core'){const d={};for(const k of ['Body','Controller','Get','Param','Post','Req','Injectable','NeedLogin'])d[k]=()=>()=>{};return d;}return original.call(this,id,parent,...args);};
const {ConstructionCustomerController}=require(file);const calls=[];const controller=new ConstructionCustomerController({confirmCustomer:(...args)=>calls.push(args)});
controller.confirm('id','token',{comment:'微信评价'},{userContext:{userId:'wx-open',userName:'微信用户',extraInfo:{phone:'13800138000',openId:'wx-open',loginProvider:'wechat'}}});
controller.confirm('id','token',{comment:'企微评价'},{userContext:{userId:'wecom-id',userName:'企业微信用户',extraInfo:{mobile:'13900139000',wecomUserId:'wecom-id',loginType:'wecom'}}});
if(calls[0][3].submitterPhone!=='13800138000'||calls[0][3].submitterAccount!=='微信用户'||calls[0][3].submitterLoginProvider!=='wechat')throw Error('微信身份映射失败');
if(calls[1][3].submitterPhone!=='13900139000'||calls[1][3].submitterAccount!=='企业微信用户'||calls[1][3].submitterLoginProvider!=='wecom')throw Error('企业微信身份映射失败');
console.log('PASS 微信/企业微信手机号、账号名、登录来源映射');
