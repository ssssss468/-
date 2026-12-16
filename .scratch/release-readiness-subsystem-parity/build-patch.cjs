const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const base = 'de7a4c2';
const existing = [
  'client/src/delivery/GridAssociationCreate.tsx',
  'client/src/delivery/legacy/pages/subsystems/SubsystemCreateDialog.tsx',
  'server/modules/delivery/grid-association-create.service.ts',
  'shared/grid-association-create.ts',
  'tests/grid-association-create.test.cjs',
];
const added = ['tests/grid-subsystem-create-parity.test.cjs', 'tests/grid-subsystem-create-component.test.cjs'];
const diff = spawnSync('git', ['diff', base, '--', ...existing], { cwd: root, encoding: 'utf8' });
if (diff.status !== 0) throw Error('Cannot build tracked diff');
let patch = diff.stdout;
for (const file of added) {
  const result = spawnSync('git', ['diff', '--no-index', '--', '/dev/null', file], { cwd: root, encoding: 'utf8' });
  if (result.status !== 1) throw Error('Cannot build new-file diff for ' + file);
  patch += result.stdout;
}
fs.writeFileSync(path.join(__dirname, '18-subsystem-create-parity.patch'), patch);
fs.writeFileSync(path.join(__dirname, 'manifest.json'), JSON.stringify({ base, existing, added }, null, 2));
console.log('Wrote ticket 18 patch and manifest relative to ' + base);
