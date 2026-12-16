// Approved narrow create capability. Both viewers still share the Base master;
// general archive updates and the old SQL creation path remain closed.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const controllerPath='server/modules/delivery/legacy/modules/subsystem/subsystem.controller.ts';
const controller=fs.readFileSync(controllerPath,'utf8');
const ast=ts.createSourceFile(controllerPath,controller,ts.ScriptTarget.Latest,true);
const cls=ast.statements.find(s=>ts.isClassDeclaration(s)&&s.name?.text==='SubsystemController');
assert.ok(cls,'Missing subsystem management controller');
assert.ok(!/DRIZZLE_DATABASE|serviceSubsystem|\.db\b/.test(controller),'Subsystem manager must read Base, not a separate SQL table');
for(const name of ['update']){
 const method=cls.members.find(m=>ts.isMethodDeclaration(m)&&m.name?.getText(ast)===name);
 assert.ok(method?.body,'Missing read-only write rejection: '+name);
 const statements=method.body.statements;
 assert.equal(statements.length,1,'Write endpoint must only reject: '+name);
 assert.ok(ts.isThrowStatement(statements[0])&&/new ForbiddenException/.test(statements[0].getText(ast)),'Write endpoint must reject with ForbiddenException: '+name);
}
const create=cls.members.find(m=>ts.isMethodDeclaration(m)&&m.name?.getText(ast)==='create');
assert.ok(create?.body && /this\.creation\.create\(body, request\.userContext\.userId\)/.test(create.body.getText(ast)),
 'Create must delegate to the approved narrow service with the actual actor');
const creation=fs.readFileSync('server/modules/service-center/subsystem-create.service.ts','utf8');
assert.match(creation,/createSubsystemSchema\.safeParse/);
assert.match(creation,/this\.base\.createOfficialSubsystem\(/);
assert.ok(!/\.insert\s*\(\s*serviceSubsystem\s*\)/.test(creation),'No SQL subsystem master');
assert.match(controller,/this\.catalog\.list\(/,'Manager must delegate to the shared catalog');
const resource=fs.readFileSync('server/modules/service-center/project-resources.service.ts','utf8');
assert.match(resource,/this\.subsystems\.list\(/,'Project tab must use the shared catalog');
const page=fs.readFileSync('client/src/delivery/legacy/pages/subsystems/SubsystemsPage.tsx','utf8');
assert.ok(!page.includes('关联合同'),'Subsystem belongs to project; no direct contract field');
assert.match(page,/ProjectResourceResult/,'Manager must use the Base pagination contract');
assert.ok(!/\.post\(|\.put\(|\.patch\(|method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/.test(page),'Read-only viewer must not send business writes');
// Historical SQL reads remain available to old work orders. New work orders must
// not reintroduce a second subsystem master through the former create endpoint.
const fieldsService=fs.readFileSync('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts','utf8');
assert.ok(!/\.insert\s*\(\s*serviceSubsystem\s*\)/.test(fieldsService),'Work orders must not create a second SQL subsystem master');
const reader=fs.readFileSync('server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.ts','utf8');
assert.match(reader,/this\.catalog\.list\(/,'Work order candidates must reuse the shared Base catalog');
assert.ok(!/\.(?:insert|update|delete|write)\s*\(/.test(reader),'The work order archive reader must remain read-only');
console.log('PASS: subsystem viewers and candidates share Base; narrow create allowed, general updates and SQL masters closed');
