const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const target = path.join(__dirname, 'sql-fixture');
(async () => {
  fs.mkdirSync(target, { recursive: true });
  const metadata = await (await fetch('https://registry.npmjs.org/@electric-sql/pglite/0.6.3')).json();
  const archive = path.join(target, 'package.tgz');
  fs.writeFileSync(archive, Buffer.from(await (await fetch(metadata.dist.tarball)).arrayBuffer()));
  execFileSync('tar', ['-xzf', archive, '-C', target]);
  console.log('PostgreSQL isolated fixture ready, PGlite 0.6.3');
})().catch(error => { console.error(error); process.exitCode = 1; });
