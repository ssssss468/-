// Publication contract: these two viewers share the Base catalog and remain
// read-only until a separately approved design changes this contract explicitly.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const controllerPath='server/modules/delivery/legacy/modules/subsystem/subsystem.controller.ts';
const controller=fs.readFileSync(controllerPath,'utf8');
const ast=ts.createSourceFile(controllerPath,controller,ts.ScriptTarget.Latest,true);
const cls=ast.statements.find(s=>ts.isClassDeclaration(s)&&s.name?.text==='SubsystemController');
assert.ok(cls,'Missing subsystem management controller');
assert.ok(!/DRIZZLE_DATABASE|serviceSubsystem|\.db\b/.test(controller),'Subsystem manager must read Base, not a separate SQL table');
for(const name of ['create','update']){
 const method=cls.members.find(m=>ts.isMethodDeclaration(m)&&m.name?.getText(ast)===name);
 assert.ok(method?.body,'Missing read-only write rejection: '+name);
 const statements=method.body.statements;
 assert.equal(statements.length,1,'Write endpoint must only reject: '+name);
 assert.ok(ts.isThrowStatement(statements[0])&&/new ForbiddenException/.test(statements[0].getText(ast)),'Write endpoint must reject with ForbiddenException: '+name);
}
assert.match(controller,/this\.catalog\.list\(/,'Manager must delegate to the shared catalog');
const resource=fs.readFileSync('server/modules/service-center/project-resources.service.ts','utf8');
assert.match(resource,/this\.subsystems\.list\(/,'Project tab must use the shared catalog');
const page=fs.readFileSync('client/src/delivery/legacy/pages/subsystems/SubsystemsPage.tsx','utf8');
assert.ok(!page.includes('关联合同'),'Subsystem belongs to project; no direct contract field');
assert.match(page,/ProjectResourceResult/,'Manager must use the Base pagination contract');
assert.ok(!/\.post\(|\.put\(|\.patch\(|method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/.test(page),'Read-only viewer must not send business writes');
console.log('PASS: subsystem manager and project tab share Base; write endpoints disabled');
