// Subsystem management now supports create, edit, change project and delete on the
// shared Base master. The old SQL subsystem master must stay closed.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require('typescript');
const controllerPath = 'server/modules/delivery/legacy/modules/subsystem/subsystem.controller.ts';
const controller = fs.readFileSync(controllerPath, 'utf8');
const ast = ts.createSourceFile(controllerPath, controller, ts.ScriptTarget.Latest, true);
const cls = ast.statements.find(s => ts.isClassDeclaration(s) && s.name?.text === 'SubsystemController');
assert.ok(cls, 'Missing subsystem management controller');
assert.ok(!/DRIZZLE_DATABASE|serviceSubsystem|\.db\b/.test(controller), 'Subsystem manager must use Base, not a separate SQL table');
const methodText = name => {
  const method = cls.members.find(m => ts.isMethodDeclaration(m) && m.name?.getText(ast) === name);
  assert.ok(method?.body, 'Missing controller method: ' + name);
  return method.body.getText(ast);
};
assert.match(methodText('list'), /this\.catalog\.list\(/, 'List must delegate to the shared catalog');
assert.match(methodText('create'), /this\.creation\.create\(body, request\.userContext\.userId, request\.userContext\.userName\)/,
  'Create must delegate to the create service with the actual actor');
assert.match(methodText('update'), /this\.manage\.update\(id, body\)/, 'Edit must delegate to the manage service');
assert.match(methodText('changeProject'), /this\.manage\.changeProject\(id, body\)/, 'Change project must delegate to the manage service');
assert.match(methodText('remove'), /this\.manage\.remove\(id\)/, 'Delete must delegate to the manage service');
const creation = fs.readFileSync('server/modules/service-center/subsystem-create.service.ts', 'utf8');
assert.match(creation, /createSubsystemSchema\.safeParse/);
assert.match(creation, /this\.base\.createOfficialSubsystem\(/);
assert.ok(!/\.insert\s*\(\s*serviceSubsystem\s*\)/.test(creation), 'No SQL subsystem master');
const manage = fs.readFileSync('server/modules/service-center/subsystem-manage.service.ts', 'utf8');
assert.match(manage, /updateSubsystemSchema\.safeParse/);
assert.match(manage, /changeSubsystemProjectSchema\.safeParse/);
assert.match(manage, /this\.base\.updateOfficialSubsystem\(/);
assert.match(manage, /this\.base\.deleteOfficialSubsystem\(/);
assert.ok(!/\.(?:insert|update|delete)\s*\(\s*serviceSubsystem\s*\)/.test(manage), 'No SQL subsystem master writes');
const resource = fs.readFileSync('server/modules/service-center/project-resources.service.ts', 'utf8');
assert.match(resource, /this\.subsystems\.list\(/, 'Project tab must use the shared catalog');
const page = fs.readFileSync('client/src/delivery/legacy/pages/subsystems/SubsystemsPage.tsx', 'utf8');
assert.ok(!page.includes('关联合同'), 'Subsystem belongs to project; no direct contract field');
assert.match(page, /ProjectResourceResult/, 'Manager must use the Base pagination contract');
for (const action of ['详情', '编辑', '变更项目', '删除']) assert.ok(page.includes(action), 'Missing list action: ' + action);
for (const field of ['子系统编号', '子系统名称', '关联项目', '服务地址', '软件系统', '软件类型', '业务系统ParkCode', '业务系统名称', '创建时间', '创建人']) {
  assert.ok(page.includes(field), 'Missing list column/filter field: ' + field);
}
const createDialog = fs.readFileSync('client/src/delivery/legacy/pages/subsystems/SubsystemCreateDialog.tsx', 'utf8');
assert.match(createDialog, /createSubsystemSchema\.safeParse/, 'Create dialog must validate the shared create contract');
assert.match(createDialog, /updateSubsystemSchema\.safeParse/, 'Edit dialog must validate the shared update contract');
assert.match(createDialog, /子系统名称/, 'Create form must collect subsystem name');
assert.match(createDialog, /服务地址/, 'Create form must collect service address');
assert.match(fs.readFileSync('client/src/delivery/legacy/pages/subsystems/ChangeSubsystemProjectDialog.tsx', 'utf8'),
  /\/project`, \{ projectId \}/, 'Change project dialog must call the dedicated project endpoint');
assert.match(fs.readFileSync('client/src/delivery/legacy/pages/subsystems/DeleteSubsystemDialog.tsx', 'utf8'),
  /http\.delete\(/, 'Delete dialog must call the delete endpoint');
// Historical SQL reads remain available to old work orders. New work orders must
// not reintroduce a second subsystem master through the former create endpoint.
const fieldsService = fs.readFileSync('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts', 'utf8');
assert.ok(!/\.insert\s*\(\s*serviceSubsystem\s*\)/.test(fieldsService), 'Work orders must not create a second SQL subsystem master');
const reader = fs.readFileSync('server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.ts', 'utf8');
assert.match(reader, /this\.catalog\.list\(/, 'Work order candidates must reuse the shared Base catalog');
assert.ok(!/\.(?:insert|update|delete|write)\s*\(/.test(reader), 'The work order archive reader must remain read-only');
console.log('PASS: subsystem management uses the shared Base master with create/edit/change-project/delete and list filters; SQL masters stay closed');
