const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const cli = 'C:/Users/AZP-G0568/.workbuddy/binaries/node/cli-connector-packages/node_modules/@larksuite/cli/bin/lark-cli.exe';
const result = JSON.parse(execFileSync(cli, ['apps', '+release-get', '--app-id', 'app_17jva2s4uvj',
  '--release-id', '7719885539461188634'], { encoding: 'utf8', windowsHide: true }));
fs.writeFileSync(__dirname + '/release.json', JSON.stringify(result, null, 2));
console.log(result);
