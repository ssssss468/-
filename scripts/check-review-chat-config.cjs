// 审核群配置校验：未配置/损坏/非法/部分配置都正确回退默认群，合法配置原样生效，默认群与原硬编码一致。
// 运行：node scripts/check-review-chat-config.cjs
const fs=require('fs'),path=require('path'),Module=require('module'),assert=require('assert/strict');
const root=path.resolve(__dirname,'..'),ts=require(root+'/node_modules/typescript');
function loadTs(file){file=path.resolve(file);const m=new Module(file,module);m.paths=Module._nodeModulePaths(root);const req=m.require.bind(m);m.require=id=>id.startsWith('.')?loadTs(path.resolve(path.dirname(file),id)+'.ts'):req(id);m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const C=loadTs(root+'/server/modules/delivery/legacy/modules/ticket/review-chat-config.ts');

// 1. 默认群 = 此前硬编码的线上群
assert.deepEqual(C.DEFAULT_REVIEW_CHATS,{construction:'oc_aa6a442be96f502a99377d5ce694404b',debugging:'oc_4068d8931f91ab6466f68b934b56c1c8'});
assert.equal(C.REVIEW_CHAT_CONFIG_KEY,'delivery-review-chats');

// 2. 未配置 → 默认
for(const v of [undefined,null,''])assert.deepEqual(C.resolveReviewChats(v),{...C.DEFAULT_REVIEW_CHATS,source:'default'});

// 3. 配置不可用 → 回退默认并给出原因，绝不抛错
const broken=[['{bad json','配置不是合法 JSON'],[{construction:'oc_x',debugging:'oc_4068d8931f91ab6466f68b934b56c1c8'},'construction'],[{construction:'oc_aa6a442be96f502a99377d5ce694404b'},'debugging'],[{construction:'oc_aa6a442be96f502a99377d5ce694404b',debugging:'oc_4068d8931f91ab6466f68b934b56c1c8',extra:1},'配置'],[42,'配置'],[['x'],'配置']];
for(const [v,expect] of broken){
 const r=C.resolveReviewChats(v);
 assert.deepEqual({construction:r.construction,debugging:r.debugging},C.DEFAULT_REVIEW_CHATS,'应回退默认群：'+JSON.stringify(v));
 assert.equal(r.source,'fallback');assert(r.problem&&r.problem.includes(expect),'应说明回退原因：'+JSON.stringify(v));
}

// 4. 合法配置 → 原样生效（字符串或对象形式均可）
const good={construction:'oc_11111111111111111111111111111111',debugging:'oc_22222222222222222222222222222222'};
assert.deepEqual(C.resolveReviewChats(JSON.stringify(good)),{...good,source:'config'});
assert.deepEqual(C.resolveReviewChats(good),{...good,source:'config'});

// 5. 管理员输入校验
assert.deepEqual(C.parseReviewChatsInput(good),good);
assert.throws(()=>C.parseReviewChatsInput({construction:'abc',debugging:'oc_22222222222222222222222222222222'}),/construction/);
assert.throws(()=>C.parseReviewChatsInput(undefined),/配置/);

// 6. 通知服务的默认群常量已指向统一定义（行为不变）
const base=root+'/server/modules/delivery/legacy/modules/ticket/';
const c=fs.readFileSync(base+'construction-review-notifications.service.ts','utf8'),d=fs.readFileSync(base+'debugging-review-notifications.service.ts','utf8');
assert(c.includes("export const REVIEW_CHAT=DEFAULT_REVIEW_CHATS.construction;"));
assert(d.includes("export const DEBUG_REVIEW_CHAT=DEFAULT_REVIEW_CHATS.debugging;"));
assert(!/oc_aa6a442be96f502a99377d5ce694404b/.test(c),'施工审核群 ID 不应再硬编码在通知服务中');
assert(!/oc_4068d8931f91ab6466f68b934b56c1c8/.test(d),'调试审核群 ID 不应再硬编码在通知服务中');

// 7. 管理端读写接口已注册为仅管理员可用
const ctl=fs.readFileSync(base+'review-chat-config.controller.ts','utf8');
assert.equal((ctl.match(/@CanRole\(\['aiservice_admin'\]\)/g)||[]).length,2,'读写都应仅管理员可用');
assert(ctl.includes("@NeedLogin()"));
const mod=fs.readFileSync(base+'ticket.module.ts','utf8');
assert(mod.includes('ReviewChatConfigController')&&mod.includes('ReviewChatConfigService'),'配置控制器与服务未注册到模块');
console.log('PASS: review chat config falls back to default group on missing/broken/invalid values; valid config applies; admin endpoints registered');
