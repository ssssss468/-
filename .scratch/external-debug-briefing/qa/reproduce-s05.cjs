// Reproduce the original adapter typo without modifying the corrected server or any business source.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const file = path.join(__dirname, 'server.cjs');
let code = fs.readFileSync(file, 'utf8');
code = code.replaceAll('debuggingState', 'debuggingStateSchema');
code = code.slice(0, code.lastIndexOf('app.listen('));
code += `
(async () => {
  await reset();
  await state.service.completeExternal(shared.id, requestId, shared.completeInput(), 'construction-group');
  const externalActor = state.data.dly_staff.find(p => p.id === shared.external).platformUserId;
  try {
    await mobile().detail(shared.id, { userContext: { userId: externalActor, roles: [] } });
    throw new Error('Expected original adapter failure');
  } catch (e) {
    const result = { reproducedAt: new Date().toISOString(), note: 'Reproduction of original QA adapter typo; not retained stack from first run', stack: e.stack };
    fs.writeFileSync(path.join(__dirname, '../results/02-s05-reproduced-stack.json'), JSON.stringify(result, null, 2));
    console.log(e.stack);
  }
})().catch(e => {console.error(e.stack);process.exitCode=1;});
`;
const m = new Module(file, module);
m.filename = file;
m.paths = Module._nodeModulePaths(__dirname);
m._compile(code, file);
