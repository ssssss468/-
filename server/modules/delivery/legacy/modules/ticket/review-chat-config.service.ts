import {BadRequestException,Inject,Injectable} from '@nestjs/common';
import {DRIZZLE_DATABASE,type PostgresJsDatabase} from '@lark-apaas/fullstack-nestjs-core';
import {eq} from 'drizzle-orm';
import {sysParam} from '../../database/schema';
import {
  DEFAULT_REVIEW_CHATS,
  REVIEW_CHAT_CONFIG_KEY,
  parseReviewChatsInput,
  resolveReviewChats,
  type ResolvedReviewChats,
  type ReviewChats,
} from './review-chat-config';

/**
 * 审核群配置读取/保存。通知服务与审核权限校验通过 resolve() 取群；
 * resolve() 永不抛错：配置缺失、损坏、非法或数据库读取失败都回退默认群。
 */
@Injectable()
export class ReviewChatConfigService{
 constructor(@Inject(DRIZZLE_DATABASE)private db:PostgresJsDatabase){}

 /** 当前生效的审核群及来源；供通知推送与审核权限校验使用。 */
 async resolve():Promise<ResolvedReviewChats>{
  let stored:unknown;
  try{
   const [row]=await this.db.select().from(sysParam).where(eq(sysParam.paramKey,REVIEW_CHAT_CONFIG_KEY));
   stored=row?row.paramValue:undefined;
  }catch(e){
   return {...DEFAULT_REVIEW_CHATS,source:'fallback',problem:'审核群配置读取失败：'+(e instanceof Error?e.message:'数据库异常')};
  }
  return resolveReviewChats(stored);
 }

 /** 管理员查看：生效配置、来源、默认值。 */
 async get(){
  const resolved=await this.resolve();
  return {...resolved,defaults:DEFAULT_REVIEW_CHATS};
 }

 /** 管理员保存；非法输入返回 400，合法时整体覆盖并返回生效结果。 */
 async set(input:unknown,userId:string){
  let data:ReviewChats;
  try{data=parseReviewChatsInput(input);}catch(e){throw new BadRequestException(e instanceof Error?e.message:'审核群配置格式不正确');}
  await this.db.insert(sysParam).values({paramKey:REVIEW_CHAT_CONFIG_KEY,paramValue:JSON.stringify(data),createdBy:userId})
   .onConflictDoUpdate({target:sysParam.paramKey,set:{paramValue:JSON.stringify(data),updatedBy:userId,updatedAt:new Date()}});
  return this.get();
 }
}
